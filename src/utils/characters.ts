import { names, type Member } from '../models/arena-gameplay.js';

export const characterTakenCode = 4409;

export const isCharacter = (value: unknown): value is number =>
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value < names.length;

export const availableCharacters = (members: readonly Member[]) => {
    const taken = new Set(members.map((member) => member.character));
    return names.map((_, id) => id).filter((id) => !taken.has(id));
};

export const fillWithBots = (humans: readonly Member[]): Member[] => [
    ...humans,
    ...availableCharacters(humans).map((character) => ({
        id: 'bot-' + character,
        name: names[character],
        character,
        bot: true,
        ready: true,
    })),
];
