import { ArenaRoom } from './arena.room.js';
import { Room, matchMaker, type Client } from '@colyseus/core';
import { randomUUID } from 'node:crypto';
import { matchmakingSettings } from '../config/matchmaking.js';
import { names } from '../models/arena-gameplay.js';
import { claimAccount, releaseAccount } from './account-presence.js';
import { randomHex } from '../utils/tokens.js';

type Entry = {
    client: Client;
    account: string;
    name: string;
    character: number;
    since: number;
    notice: string;
    offer?: Offer;
};
type Offer = {
    id: string;
    players: Entry[];
    deadline: number;
    accepted: Set<Entry>;
    launching: boolean;
};

export class SearchRoom extends Room {
    private settings = matchmakingSettings();
    private entries = new Map<string, Entry>();
    private offers = new Set<Offer>();

    onCreate = () => {
        this.onMessage('sync', (client) => this.sendStatus(this.entries.get(client.sessionId)));
        this.onMessage('cancel', (client) => this.remove(client, 'Search cancelled.'));
        this.onMessage('decline', (client, id) => {
            const entry = this.entries.get(client.sessionId);
            if (entry?.offer && entry.offer.id === id && !entry.offer.launching) {
                this.remove(client, 'A player declined.');
            }
        });
        this.onMessage('accept', (client, id) => {
            const entry = this.entries.get(client.sessionId);
            const offer = entry?.offer;
            if (
                !entry ||
                !offer ||
                offer.launching ||
                offer.id !== id ||
                Date.now() >= offer.deadline
            )
                return;
            offer.accepted.add(entry);
            this.notify(offer);
            if (offer.accepted.size === offer.players.length) {
                offer.launching = true;
                this.notify(offer);
                void this.launch(offer);
            }
        });
        this.clock.setInterval(() => this.tick(), 1000);
    };

    onJoin = (client: Client, profile: { account: string; name: string; character: number }) => {
        claimAccount(profile.account, client.sessionId);
        this.entries.set(client.sessionId, { ...profile, client, since: Date.now(), notice: '' });
        this.tick();
    };

    onLeave = (client: Client) => this.remove(client, 'A player disconnected.', false);

    private remove = (client: Client, reason: string, connected = true) => {
        const entry = this.entries.get(client.sessionId);
        if (!entry) return;
        this.entries.delete(client.sessionId);
        releaseAccount(entry.account, client.sessionId);
        if (entry.offer) this.reset(entry.offer, reason);
        if (connected) {
            client.send('ended', reason);
            client.leave(1000);
        }
    };

    private reset = (offer: Offer, reason: string) => {
        this.offers.delete(offer);
        for (const entry of offer.players) {
            delete entry.offer;
            entry.notice = reason;
            if (this.entries.has(entry.client.sessionId)) this.sendStatus(entry);
        }
    };

    private notify = (offer: Offer) => offer.players.forEach((entry) => this.sendStatus(entry));

    private sendStatus = (entry?: Entry, waiting?: number) => {
        if (!entry) return;
        const offer = entry.offer;
        const players =
            offer?.players.map((p) => ({
                name: p.name,
                character: p.character,
                accepted: offer.accepted.has(p),
                bot: false,
            })) ?? [];
        if (offer) {
            for (let character = 0; players.length < this.settings.size; character++) {
                if (!players.some((p) => p.character === character)) {
                    players.push({ name: names[character]!, character, bot: true, accepted: true });
                }
            }
        }
        entry.client.send('status', {
            phase: offer ? (offer.launching ? 'joining' : 'found') : 'searching',
            id: offer?.id,
            accepted: offer?.accepted.has(entry),
            players,
            elapsed: Math.floor((Date.now() - entry.since) / 1000),
            seconds: offer ? Math.max(0, Math.ceil((offer.deadline - Date.now()) / 1000)) : 0,
            count: offer?.players.length ?? waiting ?? this.waiting().length,
            size: this.settings.size,
            notice: entry.notice,
        });
    };

    private waiting = () => [...this.entries.values()].filter((entry) => !entry.offer);

    private tick = () => {
        const now = Date.now();
        for (const offer of this.offers) {
            if (offer.launching || now < offer.deadline) continue;
            for (const entry of offer.players.filter((p) => !offer.accepted.has(p))) {
                this.entries.delete(entry.client.sessionId);
                releaseAccount(entry.account, entry.client.sessionId);
                entry.client.send('ended', 'Match confirmation expired.');
                entry.client.leave(1000);
            }
            this.reset(offer, 'Confirmation expired. Searching again.');
        }
        const waiting = this.waiting();
        while (
            waiting.length &&
            (waiting.length >= this.settings.size ||
                now - waiting[0]!.since >= this.settings.botWait)
        ) {
            const players = waiting.splice(0, this.settings.size);
            const offer: Offer = {
                id: randomUUID(),
                players,
                deadline: now + this.settings.confirmation,
                accepted: new Set(),
                launching: false,
            };
            this.offers.add(offer);
            const taken = new Set<number>();
            for (const entry of players) {
                if (taken.has(entry.character))
                    entry.character = names.findIndex((_, i) => !taken.has(i));
                taken.add(entry.character);
                entry.offer = offer;
            }
        }
        for (const entry of this.entries.values()) this.sendStatus(entry, waiting.length);
    };

    private launch = async (offer: Offer) => {
        let roomId: string | undefined;
        try {
            const roster = offer.players.map((p) => ({
                account: p.account,
                name: p.name,
                character: p.character,
                ticket: randomHex(32),
                previous: p.client.sessionId,
            }));
            const room = await matchMaker.createRoom('glade', {
                creatorKey: randomHex(32),
                roster,
                size: this.settings.size,
            });
            roomId = room.roomId;
            const seats = await Promise.all(
                roster.map((p) =>
                    matchMaker.reserveSeatFor(room, {
                        ticket: p.ticket,
                        name: p.name,
                        character: p.character,
                    })
                )
            );
            if (!this.offers.has(offer)) throw Error('Offer cancelled');
            const arena = matchMaker.getLocalRoomById(roomId);
            if (!(arena instanceof ArenaRoom)) throw Error('Arena unavailable');
            arena.claimMatchedAccounts();
            this.offers.delete(offer);
            offer.players.forEach((entry, index) => {
                this.entries.delete(entry.client.sessionId);
                entry.client.send('seat', seats[index]);
            });
        } catch {
            if (roomId) await matchMaker.getLocalRoomById(roomId)?.disconnect();
            if (this.offers.has(offer))
                this.reset(offer, 'Could not create the match. Searching again.');
        }
    };
}
