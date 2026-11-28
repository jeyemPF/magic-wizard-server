import {
    direction,
    travelLimit,
    rules,
    type Actor,
    type Frame,
    type Impact,
    type Intent,
    type Member,
    type Phase,
    type Shot,
    type View,
} from '../models/arena-gameplay.js';

export class Match {
    phase: Phase = 'countdown';
    tick = 0;
    round = 1;
    radius = 10;
    actors: Actor[];
    starts: Actor[] = [];
    shots: Shot[] = [];
    impacts: Impact[] = [];
    record: Frame[] = [];
    inputs = new Map<string, Intent & { at: number }>();
    casts = new Map<string, number>();
    lastCast = new Map<string, number>();
    previews = new Map<string, Shot>();
    forfeits = new Set<string>();
    kills = new Map<string, number>();
    outcome = '';
    constructor(readonly members: Member[]) {
        this.actors = members.map((m) => ({
            id: m.id,
            x: 0,
            z: 0,
            aim: 0,
            alive: true,
        }));
        this.spawn();
    }
    spawn = () => {
        this.radius = Math.max(4, 12 - 2 * this.round);
        const alive = this.actors.filter((a) => a.alive);
        alive.forEach((a, i) => {
            const angle = (i / alive.length + this.round * 0.123) * Math.PI * 2;
            Object.assign(a, {
                x: Math.cos(angle) * this.radius * 0.68,
                z: Math.sin(angle) * this.radius * 0.68,
                aim: 0,
            });
        });
        this.starts = alive.map((a) => ({ ...a }));
        this.inputs.clear();
        this.lastCast.clear();
        this.casts.clear();
        this.previews.clear();
        this.record = [];
        this.shots = [];
        this.impacts = [];
    };
    input = (id: string, data: Intent) => {
        if (
            this.phase !== 'active' ||
            !data ||
            data.round !== this.round ||
            ![data.x, data.z].every((v) => Number.isFinite(v) && Math.abs(v) <= 1) ||
            !Number.isFinite(data.aim) ||
            data.aim < 0 ||
            data.aim >= 8 ||
            !Number.isSafeInteger(data.cast)
        )
            return;
        const actor = this.actors.find((a) => a.id === id && a.alive);
        if (!actor) return;
        actor.aim = data.aim;
        this.inputs.set(id, { ...data, at: this.tick });
        if (data.cast <= (this.casts.get(id) ?? 0)) return;
        this.casts.set(id, data.cast);
        if (this.tick - (this.lastCast.get(id) ?? -Infinity) < rules.cooldown)
            return;
        this.lastCast.set(id, this.tick);
        const shot = {
            owner: id,
            x: actor.x,
            z: actor.z,
            aim: actor.aim,
            distance: 0,
        };
        this.previews.set(id, { ...shot });
        this.shots.push(shot);
    };
    simulate = () => {
        for (const a of this.actors.filter((a) => a.alive)) {
            const slot = this.members.findIndex((m) => m.id === a.id);
            // Reassess remembered starting positions five times a second.
            if (this.members[slot].bot && this.tick % 6 === 0) {
                const targets = this.starts.filter((p) => p.id !== a.id);
                const target =
                    targets[
                        (slot + Math.floor(this.tick / 90)) % targets.length
                    ];
                if (target) {
                    const atTarget =
                        Math.hypot(target.x - a.x, target.z - a.z) < 0.75;
                    const aim = atTarget
                        ? a.aim
                        : (Math.round(
                              (Math.atan2(target.x - a.x, a.z - target.z) * 4) /
                                  Math.PI,
                          ) +
                              8) %
                          8;
                    const move = direction(
                        (aim + (Math.floor(this.tick / 64) % 3) + 7) % 8,
                    );
                    this.input(a.id, {
                        x: atTarget ? 0 : Math.round(move.x),
                        z: atTarget ? 0 : Math.round(move.z),
                        aim,
                        cast: this.tick + 1,
                        round: this.round,
                    });
                }
            }
            const input = this.inputs.get(a.id);
            if (!input || this.tick - input.at > 8) continue;
            const length = Math.max(1, Math.hypot(input.x, input.z));
            a.x += ((input.x / length) * 3) / rules.hz;
            a.z += ((input.z / length) * 3) / rules.hz;
            const scale = Math.min(
                1,
                (this.radius - 0.35) / (Math.hypot(a.x, a.z) || 1),
            );
            a.x *= scale;
            a.z *= scale;
        }
        this.impacts = [];
        this.shots = this.shots.filter((shot) => {
            const d = direction(shot.aim);
            const edge = travelLimit(shot.x, shot.z, shot.aim, this.radius);
            let limit = Math.min(edge, rules.fireballRange - shot.distance);
            const enemies = this.actors.filter(
                (a) => a.alive && a.id !== shot.owner,
            );
            for (const a of enemies) {
                const x = a.x - shot.x,
                    z = a.z - shot.z;
                const along = x * d.x + z * d.z;
                const disc = 0.5 ** 2 - (x * x + z * z - along * along);
                if (disc >= 0 && along + Math.sqrt(disc) >= 0)
                    limit = Math.min(
                        limit,
                        Math.max(0, along - Math.sqrt(disc)),
                    );
            }
            const step = Math.min(10 / rules.hz, limit);
            shot.x += step * d.x;
            shot.z += step * d.z;
            shot.distance += step;
            if (step < limit) return true;
            const targets = enemies
                .filter((a) => Math.hypot(a.x - shot.x, a.z - shot.z) <= 1.05)
                .map((a) => a.id);
            this.impacts.push({
                owner: shot.owner,
                x: shot.x,
                z: shot.z,
                targets,
            });
            return false;
        });
        // Resolve all contacts against the same tick's living players.
        for (const impact of this.impacts) {
            for (const id of impact.targets) {
                const target = this.actors.find((actor) => actor.id === id)!;
                if (!target.alive) continue;
                target.alive = false;
                this.kills.set(impact.owner, (this.kills.get(impact.owner) ?? 0) + 1);
                this.inputs.delete(id);
            }
        }
        this.record.push({
            actors: this.actors
                .filter((a) => this.starts.some((start) => start.id === a.id))
                .map((a) => ({ ...a })),
            shots: this.shots.map((s) => ({ ...s })),
            impacts: this.impacts,
        });
    };
    step = () => {
        if (this.phase === 'finished') return;
        if (this.phase === 'active') this.simulate();
        if (++this.tick < rules[this.phase]) return;
        this.tick = 0;
        if (this.phase === 'countdown') this.phase = 'active';
        else if (this.phase === 'active') {
            this.actors.forEach((a) => {
                if (this.forfeits.has(a.id)) a.alive = false;
            });
            this.phase = 'replay';
        } else if (this.phase === 'replay') this.phase = 'results';
        else {
            this.actors.forEach((a) => {
                if (this.forfeits.has(a.id)) a.alive = false;
            });
            const alive = this.actors.filter((a) => a.alive);
            if (alive.length <= 1 || this.round >= rules.rounds) {
                this.phase = 'finished';
                this.outcome =
                    alive.length === 1
                        ? this.members.find((m) => m.id === alive[0].id)!.name +
                          ' wins'
                        : 'Draw';
            } else {
                this.round++;
                this.phase = 'countdown';
                this.spawn();
            }
        }
    };
    view = (id: string): View => {
        const last = this.lastCast.get(id) ?? -Infinity;
        const age = this.tick - last;
        const spectating =
            this.actors.find((actor) => actor.id === id)?.alive === false;
        let frame: Frame = { actors: this.actors, shots: [], impacts: [] };
        if (this.phase === 'countdown') frame.actors = this.starts;
        if (this.phase === 'active' && spectating) {
            frame = {
                actors: this.actors.filter(
                    (actor) =>
                        actor.alive ||
                        actor.id === id ||
                        this.impacts.some((impact) =>
                            impact.targets.includes(actor.id),
                        ),
                ),
                shots: this.shots,
                impacts: this.impacts,
            };
        } else if (this.phase === 'active') {
            frame.actors = this.actors.filter((a) => a.id === id);
            const cast = this.previews.get(id);
            if (
                cast &&
                (age * 10) / rules.hz <
                    Math.min(
                        rules.fireballRange,
                        travelLimit(cast.x, cast.z, cast.aim, this.radius),
                    )
            ) {
                const d = direction(cast.aim);
                frame.shots = [
                    {
                        ...cast,
                        distance: (age * 10) / rules.hz,
                        x: cast.x + (d.x * age * 10) / rules.hz,
                        z: cast.z + (d.z * age * 10) / rules.hz,
                    },
                ];
            }
        } else if (this.phase === 'replay') {
            const end = Math.min(
                this.record.length - 1,
                Math.ceil(
                    ((this.tick + 1) * this.record.length) / rules.replay,
                ) - 1,
            );
            const start = Math.floor(
                (this.tick * this.record.length) / rules.replay,
            );
            frame = {
                ...this.record[end],
                impacts: this.record
                    .slice(start, end + 1)
                    .flatMap((f) => f.impacts),
            };
        }
        if (!frame.actors.some((actor) => actor.id === id)) {
            const own = this.actors.find((actor) => actor.id === id);
            if (own) frame = { ...frame, actors: [...frame.actors, own] };
        }
        return {
            spectating,
            phase: this.phase,
            tick: this.tick,
            round: this.round,
            radius: this.radius,
            count: this.starts.length,
            cooldown:
                this.phase === 'active' ? Math.max(0, rules.cooldown - age) : 0,
            frame,
            outcome: this.outcome,
            ...(this.phase === 'finished' && {
                leaderboard: this.members
                    .map((member) => ({ ...member, kills: this.kills.get(member.id) ?? 0 }))
                    .sort((a, b) => b.kills - a.kills),
            }),
            before: ['results', 'finished'].includes(this.phase)
                ? this.starts
                : undefined,
        };
    };
}
