export const rules = {
    slots: 10,
    cooldown: 60,
    fireballRange: 7,
    hz: 30,
    countdown: 90,
    active: 360,
    replay: 180,
    results: 120,
    rounds: 8,
};
export type Phase = 'countdown' | 'active' | 'replay' | 'results' | 'finished';
export type Member = {
    id: string;
    name: string;
    character: number;
    bot: boolean;
    ready: boolean;
};
export type Actor = {
    id: string;
    x: number;
    z: number;
    aim: number;
    alive: boolean;
};
export type Intent = {
    x: number;
    z: number;
    aim: number;
    cast: number;
    round: number;
};
export type Shot = {
    owner: string;
    x: number;
    z: number;
    aim: number;
    distance: number;
};
export type Impact = { owner: string; x: number; z: number; targets: string[] };
export type Frame = { actors: Actor[]; shots: Shot[]; impacts: Impact[] };
export type View = {
    spectating: boolean;
    phase: Phase;
    round: number;
    tick: number;
    radius: number;
    count: number;
    cooldown: number;
    frame: Frame;
    outcome: string;
    leaderboard?: (Member & { kills: number })[];
    before?: Actor[];
};
// One full turn is eight units, preserving the keyboard compass headings.
export const aimAt = (dx: number, dz: number) =>
    ((((Math.atan2(dx, -dz) * 4) / Math.PI) % 8) + 8) % 8;
export const travelLimit = (
    x: number,
    z: number,
    aim: number,
    radius: number,
) => {
    const d = direction(aim);
    const dot = x * d.x + z * d.z;
    return Math.max(
        0,
        -dot +
            Math.sqrt(Math.max(0, dot * dot + radius * radius - x * x - z * z)),
    );
};
export const direction = (angle: number) => ({
    x: Math.sin((angle * Math.PI) / 4),
    z: -Math.cos((angle * Math.PI) / 4),
});
export const names = [
    'Rowan',
    'Clover',
    'Briar',
    'Sage',
    'Fern',
    'Aspen',
    'Wren',
    'Alder',
    'Juniper',
    'Hazel',
];
