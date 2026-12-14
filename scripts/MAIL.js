async parameters => {
    const { report, token, context, changed } = parameters;
    async function mail(settings, report, token, rewardFilter = reward => Boolean(reward && Object.keys(reward).length), collected = new Set()) {
        const result = await gameApi.call('mailGetAll');
        if (token.stopped) return;
        const now = Date.now() / 1000;
        const letterIds = Object.values(result?.letters ?? {}).filter(letter => {
            if (!letter?.reward || !Object.keys(letter.reward).length) return false;
            const expires = Number(letter.availableUntil);
            if (expires && expires <= now) return false;
            return rewardFilter(letter.reward)
                || settings.collectExpiring && expires > now && expires - now < 86400;
        }).map(letter => Number(letter.id)).filter(id => Number.isSafeInteger(id) && !collected.has(id));
        if (!letterIds.length) return 'SCRIPT_NOTHING_TO_COLLECT';
        await gameApi.call('mailFarm', { letterIds });
        changed();
        letterIds.forEach(id => collected.add(id));
        report('SCRIPT_MAIL_COLLECTED', letterIds.length);
    }
    return ((settings, report, token, context) => mail(settings, report, token, undefined, context?.letters))(parameters, report, token, context);
}
