class Atrium {
    constructor(api) { this.api = api; }

    async collectCoins(report, token, context = {}) {
        const claimed = context.simpleGifts ??= new Set();
        if (claimed.has('atrium') || token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
        const result = await this.api.call('gacha_refill', { ident: 'heroGacha' });
        claimed.add('atrium');
        const amount = Number(result?.coin?.[38] ?? 0);
        if (!(amount > 0)) return 'SCRIPT_NOTHING_TO_COLLECT';
        report('SCRIPT_FREE_GIFT_AMOUNT', amount);
    }

    async summon(report, token) {
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return;
        if (!inventory || typeof inventory !== 'object') throw new Error('SCRIPT_API_ERROR');
        let remaining = Number(inventory.coin?.[38] ?? 0);
        if (!Number.isSafeInteger(remaining) || remaining < 0) throw new Error('SCRIPT_API_ERROR');
        if (!remaining) return 'SCRIPT_NOTHING_TO_COLLECT';
        let opened = 0;
        while (remaining > 0 && !token.stopped) {
            const amount = remaining > 10 ? 10 : 1;
            const result = await this.api.call('gacha_open', { ident: 'heroGacha', free: true, pack: amount === 10 });
            if (!result?.rewards || typeof result.rewards !== 'object') throw new Error('SCRIPT_API_ERROR');
            remaining -= amount;
            opened += amount;
            report('SCRIPT_RESOURCE_OPENED', opened);
        }
    }

    async collectSummonRewards(report, token) {
        const info = await this.api.call('gacha_getInfo', { ident: 'heroGacha' });
        if (token.stopped) return;
        const openings = info?.openings;
        if (!openings || !Number.isFinite(Number(openings.count)) || !Number.isFinite(Number(openings.next)))
            throw new Error('SCRIPT_API_ERROR');
        if (Number(openings.count) < Number(openings.next)) return 'SCRIPT_NOTHING_TO_COLLECT';
        const result = await this.api.call('gacha_farmOpenings', { ident: 'heroGacha' });
        if (!result?.farmed || typeof result.farmed !== 'object') throw new Error('SCRIPT_API_ERROR');
        report('SCRIPT_FREE_GIFT_COLLECTED');
    }
}
