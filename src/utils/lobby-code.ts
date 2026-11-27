import { randomInt } from 'node:crypto';
import { lobbyAlphabet } from '#game/lobby-id';

export const generateLobbyCode = () => {
    const group = () =>
        Array.from({ length: 4 }, () => lobbyAlphabet[randomInt(lobbyAlphabet.length)]).join('');
    return `${group()}-${group()}`;
};
