async parameters => {
    const { report, token, context, changed } = parameters;
    async function simpleFreeGift(kind, report, token, context = {}) {
        const claimed = context.simpleGifts ??= new Set();
        if (claimed.has(kind)) return 'SCRIPT_NOTHING_TO_COLLECT';
        if (token.stopped) return;
        const result = await gameApi.call('grandFarmCoins');
        claimed.add(kind);
        const amount = Number(result?.reward?.coin?.[2] ?? 0);
        if (!(amount > 0)) return 'SCRIPT_NOTHING_TO_COLLECT';
        changed();
        report('SCRIPT_FREE_GIFT_AMOUNT', amount);
    }
    return ((s, r, t, c) => simpleFreeGift('grand', r, t, c))(parameters, report, token, context);
}
