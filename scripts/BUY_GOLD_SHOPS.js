async parameters => {
    const { report, token, context, changed } = parameters;
    async function buyGoldShops(report, token) {
        const shops = await gameApi.call('shopGetAll');
        if (token.stopped) return;
        const potion = shops?.[1]?.slots?.[2];
        const available = slot => slot && !slot.bought && !slot.purchaseDisabled && slot.reward &&
            Object.keys(slot.cost ?? {}).length === 1 && Number(slot.cost.gold) > 0;
        const hasPotion = available(potion) && [9, 10, 11, 12].some(id => potion.reward.consumable?.[id]);
        const groups = [[17, [1,2]], [1, hasPotion ? [2,4,5,6] : [4,5,6]]];
        if (!groups.some(([shopId, ids]) => ids.some(id => available(shops?.[shopId]?.slots?.[id]))))
            return 'SCRIPT_NOTHING_TO_COLLECT';
        const user = await gameApi.call('userGetInfo');
        if (token.stopped) return;
        let gold = Number(user?.gold), count = 0;
        if (!Number.isFinite(gold) || gold < 0) throw new Error('SCRIPT_API_ERROR');
        let needExperience = false;
        if (hasPotion && Number(potion.cost.gold) <= gold) {
            const heroes = await getUnitData('hero');
            if (token.stopped) return;
            const level = Number(user?.level);
            needExperience = Number.isFinite(level) && level > 0 && Object.values(heroes ?? {}).some(hero =>
                Number(hero?.level) > 0 && Number(hero.level) < level);
        }
        for (const [shopId, ids] of groups) {
            for (const id of ids) {
                if (token.stopped) return;
                const slot = shops?.[shopId]?.slots?.[id];
                if (!available(slot) || (shopId === 1 && id === 2 && !needExperience)) continue;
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
