export const lobbyAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const normalizeLobbyId = (input: string) => {
    const value = input.trim();
    if (/^[a-f0-9]{24}$/i.test(value)) return value.toLowerCase();
    const compact = value.toUpperCase().replace(/[\s-]/g, '');
    if (
        compact.length !== 8 ||
        !Array.from(compact).every((c) => lobbyAlphabet.includes(c))
    )
        return null;
    return compact.slice(0, 4) + '-' + compact.slice(4);
};
