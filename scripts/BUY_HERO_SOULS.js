async parameters => {
    const { report, token, context, changed } = parameters;
    async function buyHeroSouls(report, token) {
        const inventory = await gameApi.call('inventoryGet');
        if (token.stopped) return;
        const shops = await gameApi.call('shopGetAll');
        if (token.stopped) return;
        const coins = { ...inventory?.coin };
        let count = 0;
        for (const shopId of [4, 5, 6, 8, 9, 10, 17]) {
            for (const slot of Object.values(shops?.[shopId]?.slots ?? {})) {
                if (token.stopped) return;
                if (!slot || slot.bought || slot.purchaseDisabled || !slot.reward?.fragmentHero) continue;
                const costs = slot.cost;
                if (!costs || Object.keys(costs).length !== 1 || !costs.coin || typeof costs.coin !== 'object') continue;
                const entries = Object.entries(costs.coin);
                if (!entries.length || entries.some(([id, value]) => !(Number(value) > 0) || !(Number(coins[id]) >= Number(value)))) continue;
                await gameApi.call('shopBuy', { shopId, slot: slot.id, cost: slot.cost, reward: slot.reward });
                changed();
                for (const [id, value] of entries) coins[id] = Number(coins[id]) - Number(value);
                report('SCRIPT_SHOP_BOUGHT', ++count);
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t) => buyHeroSouls(r, t))(parameters, report, token, context);
}
