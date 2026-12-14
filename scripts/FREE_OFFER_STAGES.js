async parameters => {
    const { report, token, context, changed } = parameters;
    async function freeOfferStages(report, token, context = {}) {
        const claimed = context.offerStages ??= new Set();
        const offers = await gameApi.call('specialOffer_getAll');
        if (token.stopped) return;
        let count = 0;
        for (const offer of Object.values(offers ?? {})) {
            if (token.stopped) return;
            if (offer?.offerType !== 'stagesOffer' || Number(offer.farmedStage) !== -1 || offer.id == null || claimed.has(String(offer.id)) || !Array.isArray(offer.offerData?.stages)) continue;
            claimed.add(String(offer.id));
            for (const stage of offer.offerData.stages) {
                if (token.stopped) return;
                if (!stage || stage.billingId) break;
                await gameApi.call('specialOffer_farmReward', { offerId: offer.id });
                changed();
                report('SCRIPT_STAGE_OFFERS_COLLECTED', ++count);
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t, c) => freeOfferStages(r, t, c))(parameters, report, token, context);
}
