async parameters => {
    const { report, token, context, changed } = parameters;
    async function offerGifts(report, token, context = {}) {
        const claimed = context.offerGifts ??= new Set();
        const offers = await gameApi.call('offerGetAll');
        if (token.stopped) return;
        let count = 0;
        for (const offer of Object.values(offers ?? {})) {
            if (token.stopped) return;
            if (offer?.type !== 'reward' || offer.freeRewardObtained || !offer.reward || offer.id == null || claimed.has(String(offer.id))) continue;
            await gameApi.call('offerFarmReward', { offerId: offer.id });
            changed();
            claimed.add(String(offer.id));
            report('SCRIPT_OFFER_GIFTS_COLLECTED', ++count);
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t, c) => offerGifts(r, t, c))(parameters, report, token, context);
}
