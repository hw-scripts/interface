async ({ report, token, context, changed }) => {
    const claimed = context.simpleGifts ??= new Set();
    if (claimed.has('atrium') || token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    const result = await gameApi.call('gacha_refill', { ident: 'heroGacha' });
    claimed.add('atrium');
    const amount = Number(result?.coin?.[38] ?? 0);
    if (!(amount > 0)) return 'SCRIPT_NOTHING_TO_COLLECT';
    changed();
    report('SCRIPT_FREE_GIFT_AMOUNT', amount);
}
