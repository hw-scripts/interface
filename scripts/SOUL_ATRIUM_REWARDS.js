async ({ report, token, changed }) => {
    const info = await gameApi.call('gacha_getInfo', { ident: 'heroGacha' });
    if (token.stopped) return;
    const openings = info?.openings;
    if (!openings || !Number.isFinite(Number(openings.count)) || !Number.isFinite(Number(openings.next)))
        throw new Error('SCRIPT_API_ERROR');
    if (Number(openings.count) < Number(openings.next)) return 'SCRIPT_NOTHING_TO_COLLECT';
    const result = await gameApi.call('gacha_farmOpenings', { ident: 'heroGacha' });
    if (!result?.farmed || typeof result.farmed !== 'object' || Array.isArray(result.farmed)) throw new Error('SCRIPT_API_ERROR');
    if (!Object.keys(result.farmed).length) return 'SCRIPT_NOTHING_TO_COLLECT';
    changed();
    report('SCRIPT_FREE_GIFT_COLLECTED');
}
