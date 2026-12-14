async parameters => {
    const { report, token, context, changed } = parameters;
    async function buyGoldShops(report, token) {
        const shops = await gameApi.call('shopGetAll');
        if (token.stopped) return;
        const user = await gameApi.call('userGetInfo');
        if (token.stopped) return;
        let gold = Number(user?.gold), count = 0;
        if (!Number.isFinite(gold) || gold < 0) throw new Error('SCRIPT_API_ERROR');
        const potion = shops?.[1]?.slots?.[2];
        let needExperience = false;
        if (potion && !potion.bought && !potion.purchaseDisabled && potion.cost?.gold &&
            Object.keys(potion.cost).length === 1 && [9, 10, 11, 12].some(id => potion.reward?.consumable?.[id])) {
            const heroes = await gameApi.call('heroGetAll');
            if (token.stopped) return;
            const level = Number(user?.level);
            needExperience = Number.isFinite(level) && level > 0 && Object.values(heroes ?? {}).some(hero =>
                Number(hero?.level) > 0 && Number(hero.level) < level);
        }
        for (const [shopId, ids] of [[17, [1,2]], [1, needExperience ? [2,4,5,6] : [4,5,6]]]) {
            for (const id of ids) {
                if (token.stopped) return;
                const slot = shops?.[shopId]?.slots?.[id];
                if (!slot || slot.bought || slot.purchaseDisabled || !slot.reward || Object.keys(slot.cost ?? {}).length !== 1) continue;
                const price = Number(slot.cost?.gold);
                if (!(price > 0) || price > gold) continue;
                await gameApi.call('shopBuy', { shopId, slot: id, cost: slot.cost, reward: slot.reward });
                changed();
                gold -= price;
                report('SCRIPT_SHOP_BOUGHT', ++count);
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t) => buyGoldShops(r, t))(parameters, report, token, context);
}
