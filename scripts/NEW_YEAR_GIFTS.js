async ({ report, token, changed }) => {
    if (token.stopped) return;
    const response = await gameApi.call('newYearGiftGet', { type: 0 });
    if (!Array.isArray(response?.gifts)) throw new Error('SCRIPT_API_ERROR');
    let opened = 0;
    for (const gift of response.gifts) {
        if (token.stopped) return;
        if (Number(gift?.opened) !== 0) continue;
        if (gift.id == null) throw new Error('SCRIPT_API_ERROR');
        await gameApi.call('newYearGiftOpen', { giftId: gift.id });
        changed();
        report('SCRIPT_NEW_YEAR_GIFT_OPENED', ++opened);
    }
    if (!opened) return 'SCRIPT_NOTHING_TO_COLLECT';
}
