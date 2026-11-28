const locations = new Map<string, string>();

export const accountIsBusy = (account: string) => locations.has(account);

export const claimAccount = (account: string, location: string, previous?: string) => {
    if (locations.get(account) !== previous) {
        throw Object.assign(new Error('Account is already searching or playing.'), { status: 409 });
    }
    locations.set(account, location);
};

export const releaseAccount = (account: string, location: string) => {
    if (locations.get(account) === location) locations.delete(account);
};
