async ({ report, token, changed }) => {
    if (token.stopped) return;
    const rewards = await gameApi.call('titanArenaFarmDailyReward');
    if (!rewards || typeof rewards !== 'object' || Array.isArray(rewards)) throw new Error('SCRIPT_API_ERROR');
    let coins = 0;
    for (const reward of Object.values(rewards)) {
        const value = Number(reward?.coin?.[18]);
        if (!Number.isFinite(value) || value < 0) throw new Error('SCRIPT_API_ERROR');
        coins += value;
    }
    if (coins <= 0) return 'SCRIPT_NOTHING_TO_COLLECT';
    changed();
    report('SCRIPT_FREE_GIFT_AMOUNT', coins);
}
