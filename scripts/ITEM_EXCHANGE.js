async parameters => {
    const { report, token, context, changed } = parameters;
    async function exchangeItems(settings, report, token) {
        const input = String(settings.itemReserves ?? '').trim();
        if (!/^\d+(?:\D+\d+){6}$/.test(input)) throw new Error('SCRIPT_EXCHANGE_INVALID_RESERVES');
        const reserves = input.split(/\D+/).map(Number);
        const requested = Number(settings.targetActivity ?? 0);
        if (!reserves.every(Number.isSafeInteger) || !Number.isSafeInteger(requested) || requested < 1)
            throw new Error('SCRIPT_EXCHANGE_INVALID_RESERVES');
        const items = theGame.lib?.inventoryItem;
        const colors = theGame.lib?.enum?.heroColor;
        const heroLibrary = theGame.lib?.hero;
        if (!items || !colors || !heroLibrary) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const ActivityExchange = await Loader.loadClass('InterfaceActivityExchange');
        let inventory = await gameApi.call('inventoryGet');
        let clan = await gameApi.call('clanGetInfo');
        const heroes = await getUnitData('hero');
        const initial = Number(clan?.stat?.todayItemsActivity);
        if (!Number.isFinite(initial)) throw new Error('SCRIPT_EXCHANGE_COUNTER');
        const target = Math.min(requested, Math.max(0, 2000 - initial));
        let current = initial;
        while (!token.stopped && current - initial < target && current < 2000) {
            const protectedItems = ActivityExchange.calculateHeroEquipmentProtection(heroes, heroLibrary, items, inventory);
            const plan = ActivityExchange.planActivityExchange(inventory, items, colors, reserves,
                target - (current - initial), 2000 - current, protectedItems);
            if (!(plan.activity > 0)) break;
            await gameApi.call('clanItemsForActivity', { items: plan.items });
            changed();
            if (token.stopped) return;
            clan = await gameApi.call('clanGetInfo');
            const next = Number(clan?.stat?.todayItemsActivity);
            if (!Number.isFinite(next) || next <= current) throw new Error('SCRIPT_EXCHANGE_COUNTER');
            current = next;
            if (current - initial < target && current < 2000 && !token.stopped) inventory = await gameApi.call('inventoryGet');
            report('SCRIPT_EXCHANGE_PROGRESS', `${current - initial}/${target}`);
        }
        if (!token.stopped) report('SCRIPT_EXCHANGE_PROGRESS', `${current - initial}/${target}`);
    }
    return ((settings, report, token) => exchangeItems(settings, report, token))(parameters, report, token, context);
}
