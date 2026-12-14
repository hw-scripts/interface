async parameters => {
    const { report, token, context, changed } = parameters;
    async function dailyFreeGift(kind, report, token, context = {}) {
        const claimed = context.dailyGifts ??= new Set();
        if (claimed.has(kind)) return 'SCRIPT_NOTHING_TO_COLLECT';
        const subscription = kind === 'subscription';
        const info = await gameApi.call(subscription ? 'subscriptionGetInfo' : 'zeppelinGiftGet');
        if (token.stopped) return;
        const available = subscription ? info?.dailyReward?.availableFarm : info?.available;
        if (!available) return 'SCRIPT_NOTHING_TO_COLLECT';
        await gameApi.call(subscription ? 'subscriptionFarm' : 'zeppelinGiftFarm');
        changed();
        claimed.add(kind);
        report('SCRIPT_FREE_GIFT_COLLECTED');
    }
    return ((s, r, t, c) => dailyFreeGift('subscription', r, t, c))(parameters, report, token, context);
}
