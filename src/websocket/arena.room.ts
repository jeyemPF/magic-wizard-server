import { recordRank, type progress } from '../models/rank.js';
import { claimAccount, releaseAccount } from './account-presence.js';
import { cleanNickname } from '../utils/nickname.js';
import { generateLobbyCode } from '../utils/lobby-code.js';
import { formatCommandError } from '../utils/socket-response.js';
import { randomHex } from '../utils/tokens.js';
import { Room, ServerError, type Client } from '@colyseus/core';
import { ArenaLobby } from '../models/arena.js';
import { accountForToken } from '../controllers/accounts.controller.js';
import { Match } from './match.js';
import { rules, type Member } from '../models/arena-gameplay.js';
import { characterTakenCode, fillWithBots, isCharacter } from '../utils/characters.js';

type MatchedPlayer = { account: string; name: string; character: number; previous: string; ticket: string };

export class ArenaRoom extends Room {
    maxClients = rules.slots;
    private kind: 'PRIVATE_LOBBY' | 'MATCHMAKING' = 'PRIVATE_LOBBY';
    get sessionType() {
        return this.kind;
    }
    private roster: MatchedPlayer[] | undefined;
    private selections = new Set<string>();

    claimMatchedAccounts = () => {
        for (const player of this.roster ?? []) {
            claimAccount(player.account, this.roomId, player.previous);
        }
    };

    private startWhenSelected = () => {
        if (!this.roster || this.offline.size || this.selections.size !== this.roster.length) return;
        this.roster = undefined;
        this.selections.clear();
        for (const member of this.members) member.ready = true;
        this.command(this.host, 'start');
    };
    token = randomHex(24);
    creatorKey = '';
    host = '';
    members: Member[] = [];
    match: Match | undefined;
    private rankResults = new Map<string, ReturnType<typeof progress>>();
    private rankState: 'unranked' | 'saving' | 'failed' = 'unranked';
    private rankWrite: Promise<void> | undefined;
    private readonly rankMatch = randomHex(24);

    private settleRanks() {
        const match = this.match!;
        if (match.phase !== 'finished' || this.rankWrite || this.rankState === 'unranked') return;
        const survivors = match.actors.filter(actor => actor.alive);
        const forfeits = new Set(match.forfeits);
        const completedAt = new Date();
        const changes = [...this.accounts].map(([id, account]) => ({
            id, account, change: forfeits.has(id) ? -15 : survivors.length === 1
                ? (survivors[0]?.id === id ? 30 : -10) : 0,
        }));
        this.rankWrite = (async () => {
            for (let attempt = 0; attempt < 3; attempt++) {
                const writes = await Promise.allSettled(changes.map(async ({ id, account, change }) => {
                    if (!this.rankResults.has(id)) this.rankResults.set(id, await recordRank(account, this.rankMatch, change, completedAt));
                }));
                if (writes.every(write => write.status === 'fulfilled')) break;
                if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
                else {
                    this.rankState = 'failed';
                    console.error('Rank settlement failed for match', this.rankMatch);
                }
            }
            this.publish();
        })();
    }

    private viewFor(id: string) {
        const view = this.match!.view(id);
        return view.phase === 'finished' && this.kind === 'MATCHMAKING'
            ? { ...view, ranking: this.rankResults.get(id) ?? this.rankState } : view;
    }

    private matchNumber = 0;
    readonly expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    private writes = Promise.resolve();
    private credentials = new Map<string, string>();
    private accounts = new Map<string, string>();
    private offline = new Set<string>();
    private removed = new Set<string>();
    private kickedBots = new Set<string>();

    private startingRoster = () =>
        fillWithBots(this.members)
            .filter((player) => !player.bot || !this.kickedBots.has(player.id))
            .slice(0, this.maxClients);

    snapshot = () => ({
        selecting: !!this.roster,
        selected: [...this.selections],
        capacity: this.maxClients,
        kickedBots: [...this.kickedBots],
        members: this.members,
        host: this.host,
        sessionType: this.sessionType,
        ...(this.sessionType === 'PRIVATE_LOBBY' && { invite: this.token }),
        matchNumber: this.matchNumber,
        roomId: this.roomId,
        disconnected: [...this.offline],
        registered: [...this.accounts.keys()],
        phase: this.match ? 'playing' : 'waiting',
        expiresAt: this.expiresAt,
    });

    private persist = (phase: string) => {
        if (this.sessionType === 'MATCHMAKING') return this.writes;
        const state = {
            host: this.host,
            phase,
            members: this.members.map((member) => ({ ...member })),
        };
        this.writes = this.writes
            .then(async () => {
                await ArenaLobby.updateOne({ _id: this.roomId }, { $set: state });
            })
            .catch(() => {
                console.error('Arena lobby checkpoint failed');
            });
        return this.writes;
    };

    memberFor = (token: string) => {
        for (const [id, credential] of this.credentials) {
            if (token === credential) {
                return id;
            }
        }

        throw Object.assign(new Error('Invalid player session'), { status: 403 });
    };

    command = (
        id: string,
        action: 'profile' | 'ready' | 'start' | 'leave' | 'remove' | 'removeBot',
        data: { name?: unknown; character?: unknown; target?: unknown } = {}
    ) => {
        const member = this.members.find((player) => player.id === id);
        if (!member || this.offline.has(id) || this.removed.has(id)) {
            throw Object.assign(new Error('Player unavailable'), { status: 403 });
        }
        if (this.roster || this.match || Date.now() >= this.expiresAt.getTime()) {
            throw Object.assign(new Error('Lobby unavailable'), { status: 409 });
        }
        if (action === 'start' || action === 'remove' || action === 'removeBot') {
            if (id !== this.host) {
                throw Object.assign(new Error('Host required'), { status: 403 });
            }
        }
        if (action === 'removeBot') {
            const bot = this.startingRoster().find((player) => player.bot && player.id === data.target);
            if (this.kind !== 'PRIVATE_LOBBY' || !bot) {
                throw Object.assign(new Error('Bot unavailable'), { status: 409 });
            }
            this.kickedBots.add(bot.id);
            this.lobby();
            return;
        }
        if (action === 'remove' || action === 'leave') {
            const target = action === 'leave' ? id : data.target;
            const player = this.members.find((entry) => entry.id === target);
            if (!player || (action === 'remove' && target === id)) {
                throw Object.assign(new Error('Invalid target'), { status: 400 });
            }
            this.removed.add(player.id);
            this.dropMember(player.id);
            this.clients.getById(player.id)?.leave(1000);
            if (action === 'remove') {
                this.broadcast('player_removed', { id: player.id });
            }
            return;
        }
        if (action === 'start') {
            if (this.offline.size || this.members.some((player) => !player.ready)) {
                throw Object.assign(new Error('Players are not ready'), { status: 409 });
            }
            this.members = this.startingRoster();
            this.matchNumber++;
            this.match = new Match(this.members);
            if (this.kind === 'MATCHMAKING' && this.members.length >= 2 && this.members.every(p => !p.bot && this.accounts.has(p.id))) this.rankState = 'saving';
            this.broadcast('match_started', { roomId: this.roomId, members: this.members });
            this.lobby();
            this.publish();
            return;
        }
        if (action === 'ready') {
            member.ready = !member.ready;
        } else {
            const name = cleanNickname(data.name ?? member.name);
            const character = data.character ?? member.character;
            if (!name || !isCharacter(character)) {
                throw Object.assign(new Error('Invalid player profile'), { status: 400 });
            }
            if (this.members.some((other) => other.id !== id && other.character === character)) {
                throw Object.assign(new Error('Wizard taken'), { status: 409 });
            }
            member.name = name;
            member.character = character;
        }
        this.broadcast('player_updated', { id });
        this.lobby();
    };

    private dropMember = (id: string) => {
        this.members = this.members.filter((member) => member.id !== id);
        this.credentials.delete(id);
        const account = this.accounts.get(id);
        if (account) releaseAccount(account, this.roomId);
        this.accounts.delete(id);
        this.offline.delete(id);
        if (this.host === id) {
            this.host =
                this.members.find((member) => !this.offline.has(member.id))?.id ??
                this.members[0]?.id ??
                '';
            this.broadcast('host_changed', { host: this.host });
        }
        this.broadcast('player_left', { id });
        this.lobby();
    };

    onDispose = async () => {
        for (const account of this.accounts.values()) releaseAccount(account, this.roomId);
        for (const player of this.roster ?? []) releaseAccount(player.account, this.roomId);
        await this.rankWrite;
        return this.persist('closed');
    };
    onCreate = async (options: { creatorKey?: string; roster?: MatchedPlayer[]; size?: number }) => {
        this.creatorKey = typeof options.creatorKey === 'string' ? options.creatorKey : '';
        if (this.creatorKey.length < 30) {
            throw Error('Missing creator credential');
        }
        this.roster = options.roster;
        this.kind = this.roster ? 'MATCHMAKING' : 'PRIVATE_LOBBY';
        this.maxClients = options.size ?? rules.slots;
        if (this.roster) {
            this.clock.setTimeout(() => {
                if (this.roster) void this.disconnect(4000);
            }, 90000);
        }
        await this.setPrivate(true);
        if (this.sessionType === 'PRIVATE_LOBBY') {
            for (let attempt = 0; attempt < 5; attempt++) {
                const code = generateLobbyCode();
                try {
                    await ArenaLobby.create({ _id: code, phase: 'waiting', expiresAt: this.expiresAt });
                    this.roomId = code;
                    break;
                } catch (err) {
                    if (
                        attempt === 4 ||
                        !err ||
                        typeof err !== 'object' ||
                        !('code' in err) ||
                        err.code !== 11000
                    ) {
                        throw err;
                    }
                }
            }
        }
        this.clock.setTimeout(() => void this.disconnect(), this.expiresAt.getTime() - Date.now());
        for (const action of ['ready', 'start'] as const) {
            this.onMessage(action, (client) => {
                try {
                    this.command(client.sessionId, action);
                } catch {
                    client.send('command_error', formatCommandError('Action unavailable.'));
                }
            });
        }
        this.onMessage('select_wizard', (client, data) => {
            const member = this.members.find((p) => p.id === client.sessionId);
            if (!this.roster || !member || this.selections.has(member.id)) return;
            const character = data?.character;
            const name = cleanNickname(data?.name);
            if (!isCharacter(character) || !name ||
                this.members.some((p) => p.id !== member.id && this.selections.has(p.id) && p.character === character)) {
                client.send('selection_error', 'That wizard is unavailable. Choose another.');
                return;
            }
            member.character = character;
            member.name = name;
            this.selections.add(member.id);
            this.lobby();
            this.startWhenSelected();
        });
        this.onMessage('return_to_lobby', (client, matchNumber: unknown) => {
            const match = this.match;
            if (this.sessionType !== 'PRIVATE_LOBBY' || match?.phase !== 'finished' || matchNumber !== this.matchNumber ||
                !this.credentials.has(client.sessionId) || this.offline.has(client.sessionId) ||
                match.forfeits.has(client.sessionId)) {
                return;
            }

            this.members = this.members.filter((member) => !member.bot && !match.forfeits.has(member.id));
            for (const id of match.forfeits) {
                this.credentials.delete(id);
                this.accounts.delete(id);
                this.offline.delete(id);
            }
            if (!this.members.some((member) => member.id === this.host)) {
                this.host = this.members.find((member) => !this.offline.has(member.id))?.id ?? client.sessionId;
            }
            for (const member of this.members) {
                member.ready = member.id === this.host;
            }
            this.match = undefined;
            accumulatedMs = 0;
            this.lobby();
        });
        this.onMessage('intent', (client, data) => this.match?.input(client.sessionId, data));
        this.onMessage('sync', (client) => {
            client.send('player_session', { token: this.credentials.get(client.sessionId) });
            if (this.match?.phase === 'replay') {
                client.send('record', this.match.record);
            }
            client.send('lobby', this.snapshot());
            client.send('lobby_updated', this.snapshot());
            if (this.match) {
                client.send('view', this.viewFor(client.sessionId));
            }
        });
        const tickDurationMs = 1000 / rules.hz;
        let accumulatedMs = 0;
        this.setSimulationInterval((delta) => {
            if (!this.match || this.match.phase === 'finished') {
                return;
            }
            accumulatedMs += Math.min(delta, 250);
            while (accumulatedMs >= tickDurationMs) {
                accumulatedMs -= tickDurationMs;
                this.match.step();
                this.settleRanks();
                if (this.match.phase === 'replay' && this.match.tick === 0) {
                    this.broadcast('record', this.match.record);
                }
                this.publish();
            }
        }, tickDurationMs);
    };

    onAuth = async (
        _client: Client,
        options: { creatorKey?: string; invite?: string; accountToken?: string; ticket?: string }
    ) => {
        if (this.sessionType === 'MATCHMAKING') {
            const player = this.roster?.find((p) => p.ticket === options.ticket);
            if (!player) throw new ServerError(403, 'Reserved match.');
            return { account: player.account };
        }
        if (this.match) {
            throw Error('The match has already started.');
        }
        if (
            !(this.creatorKey && options.creatorKey === this.creatorKey) &&
            options.invite !== this.token
        ) {
            throw Error('Invalid invitation.');
        }
        return { account: await accountForToken(options.accountToken) };
    };

    onJoin = (
        client: Client,
        options: { name?: string; creatorKey?: string; character?: unknown }
    ) => {
        if (this.match) {
            throw Error('Match in progress.');
        }
        // Validate and claim in the same synchronous join. Availability shown in
        // the chooser can change while another player confirms their wizard.
        const account = client.auth?.account;
        if (account && [...this.accounts.values()].includes(account)) {
            throw new ServerError(409, 'Account already joined.');
        }
        const character = options.character;
        if (!isCharacter(character)) {
            throw Error('Select a wizard.');
        }
        if (!this.roster && this.members.some((member) => member.character === character)) {
            throw new ServerError(
                characterTakenCode,
                JSON.stringify(this.members.map((member) => member.character))
            );
        }
        const name = cleanNickname(options.name);
        if (!name) {
            throw Error('Invalid wizard nickname.');
        }
        if (account && !this.roster) claimAccount(account, this.roomId);
        if (this.roster && !this.host) this.host = client.sessionId;
        if (this.creatorKey && options.creatorKey === this.creatorKey) {
            this.host = client.sessionId;
            this.creatorKey = '';
        }
        if (account) {
            this.accounts.set(client.sessionId, account);
        }
        this.credentials.set(client.sessionId, randomHex(32));
        this.members.push({
            id: client.sessionId,
            character,
            name,
            ready: this.host === client.sessionId,
            bot: false,
        });
        this.broadcast('player_joined', { id: client.sessionId });
        this.lobby();
    };

    lobby = () => {
        this.broadcast('lobby_updated', this.snapshot());
        this.broadcast('lobby', this.snapshot());
        void this.persist(this.match ? 'playing' : 'waiting');
    };

    publish = () =>
        this.clients.forEach((client) => client.send('view', this.viewFor(client.sessionId)));
    onDrop = (client: Client) => {
        if (!this.members.some((member) => member.id === client.sessionId)) {
            return;
        }
        this.match?.inputs.delete(client.sessionId);
        this.offline.add(client.sessionId);
        this.broadcast('player_updated', { id: client.sessionId });
        this.lobby();
        this.allowReconnection(client, 10);
    };

    onReconnect = (client: Client) => {
        if (this.removed.has(client.sessionId)) {
            client.leave(1000);
            return;
        }
        this.offline.delete(client.sessionId);
        this.startWhenSelected();
        this.broadcast('player_updated', { id: client.sessionId });
        this.lobby();
        if (this.match?.phase === 'replay') {
            client.send('record', this.match.record);
        }
        if (this.match) {
            client.send('view', this.viewFor(client.sessionId));
        }
    };

    onLeave = (client: Client) => {
        if (!this.members.some((member) => member.id === client.sessionId)) {
            return;
        }
        if (this.roster) {
            void this.disconnect(4000);
            return;
        }
        if (this.match) {
            const account = this.accounts.get(client.sessionId);
            if (account) releaseAccount(account, this.roomId);
            this.match.forfeits.add(client.sessionId);
            return;
        }
        this.dropMember(client.sessionId);
    };
}



