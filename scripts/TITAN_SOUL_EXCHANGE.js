async parameters => {
    const { report, token, context, changed } = parameters;
    async function exchangeSoulStones(kind, report, token) {
        const titan = kind === 'titan';
        const inventory = await gameApi.call('inventoryGet');
        if (token.stopped) return;
        const stones = inventory?.[titan ? 'fragmentTitan' : 'fragmentHero'] ?? {};
        if (!Object.values(stones).some(count => Number(count) > 0)) return 'SCRIPT_NOTHING_TO_COLLECT';
        const heroes = await gameApi.call(titan ? 'titanGetAll' : 'heroGetAll');
        if (token.stopped) return;
        if (!Object.entries(stones).some(([id, count]) => Number(count) > 0 && Number(heroes?.[id]?.star) === 6))
            return 'SCRIPT_NOTHING_TO_COLLECT';
        const result = await gameApi.call(titan ? 'inventoryExchangeTitanStones' : 'inventoryExchangeStones');
        const coins = Number(result?.reward?.coin?.[titan ? 15 : 5]);
        if (!Number.isFinite(coins) || coins <= 0) throw new Error('SCRIPT_SOUL_EXCHANGE_INVALID');
        changed();
        report('SCRIPT_SOUL_EXCHANGE_COINS', coins);
    }
    return ((s, r, t) => exchangeSoulStones('titan', r, t))(parameters, report, token, context);
}
