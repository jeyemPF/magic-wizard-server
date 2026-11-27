export const nicknameLimit = 20;

export const cleanNickname = (input: unknown) => {
    if (typeof input !== 'string') return null;
    const name = input.normalize('NFKC').trim();
    if (
        !name ||
        [...name].length > nicknameLimit ||
        !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} _'-]*$/u.test(name) ||
        /\b(?:fuck\w*|shit\w*|bitch\w*)\b/i.test(name)
    )
        return null;
    return name;
};
