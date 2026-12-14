async parameters => {
    const { report, token, context, changed } = parameters;
    async function sendGuildGifts(report, token) {
        const available = await gameApi.call('clanGetAvailableDailyGifts');
        if (token.stopped) return;
        if (!Array.isArray(available?.giftUids)) throw new Error('SCRIPT_API_ERROR');
        if (!available.giftUids.length) return 'SCRIPT_NOTHING_TO_COLLECT';
        const sent = await gameApi.call('clanSendDailyGifts');
        if (!Array.isArray(sent)) throw new Error('SCRIPT_API_ERROR');
        if (!sent.length) return 'SCRIPT_NOTHING_TO_COLLECT';
        changed();
        report('SCRIPT_GUILD_GIFTS_SENT', sent.length);
    }
    return ((s, r, t) => sendGuildGifts(r, t))(parameters, report, token, context);
}
