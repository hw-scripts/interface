async parameters => {
    const { report, token, context, changed } = parameters;
    async function upgradeTitanGift(report, token) {
        const library = theGame.lib?.titanGift;
        if (!library) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let controls;
        try { controls = JSON.parse(userStorage.get('heroTitanGift:order:controls') || '{}'); } catch { controls = {}; }
        let count = 0;
        const initialHeroes = await getUnitData('hero');
        if (token.stopped) return;
        let savedOrder;
        try { savedOrder = JSON.parse(userStorage.get('heroTitanGift:order') || '[]'); } catch { savedOrder = []; }
        const ids = [...new Set([...(Array.isArray(savedOrder) ? savedOrder.map(Number) : []),
            ...Object.values(initialHeroes).sort((a, b) => Number(b.power || 0) - Number(a.power || 0)).map(hero => Number(hero.id))])];
        for (const id of ids) {
            if (token.stopped) return;
            if (controls?.[id]?.gift === false) continue;
            while (!token.stopped) {
                const heroes = await getUnitData('hero');
                if (token.stopped) return;
                const hero = heroes?.[id];
                const level = Number(hero?.titanGiftLevel);
                if (!hero || !Number.isSafeInteger(level) || level < 0) throw new Error('SCRIPT_API_ERROR');
                if (level >= 30) break;
                const cost = library[level + 1]?.cost;
                const goldCost = Number(cost?.gold), resourceCost = Number(cost?.consumable?.[24]);
                if (!Number.isSafeInteger(goldCost) || goldCost < 0 || !Number.isSafeInteger(resourceCost) || resourceCost < 0)
                    throw new Error('SCRIPT_LIBRARY_NOT_READY');
                const user = await gameApi.call('userGetInfo');
                if (token.stopped) return;
                const inventory = await gameApi.call('inventoryGet');
                if (token.stopped) return;
                const gold = Number(user?.gold), resource = Number(inventory?.consumable?.[24] ?? 0);
                if (!Number.isSafeInteger(gold) || gold < 0 || !Number.isSafeInteger(resource) || resource < 0) throw new Error('SCRIPT_API_ERROR');
                if (gold < goldCost || resource < resourceCost) break;
                await gameApi.call('heroTitanGiftLevelUp', { heroId: id });
                changed();
                if (token.stopped) return;
                const updated = await getUnitData('hero');
                if (token.stopped) return;
                if (Number(updated?.[id]?.titanGiftLevel) !== level + 1) throw new Error('SCRIPT_API_ERROR');
                interfaceHeroes[id]?.update(updated[id]);
                report('SCRIPT_SKILLS_UPGRADED', ++count);
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((settings, report, token) => upgradeTitanGift(report, token))(parameters, report, token, context);
}
