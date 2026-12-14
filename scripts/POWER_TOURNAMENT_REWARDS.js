async parameters => {
    const { report, token, context, changed } = parameters;
    async function availableRewardSource(section, action, report) {
        try { return await action(); }
        catch (error) {
            const message = String(error?.message ?? '');
            if (/(^|[:\\])(NotAvailable|Already)$/.test(String(error?.rpcErrorName ?? '')) || /^Undefined call [A-Za-z0-9_]+\(\)$/.test(message)) return 'SCRIPT_NOTHING_TO_COLLECT';
            this.rewardFailures?.push({ section, error });
            console.warn('Reward source failed:', section, error);
            report('SCRIPT_REWARD_SOURCE_FAILED', `${section}: ${message || 'SCRIPT_API_ERROR'}`, { error });
            return 'SCRIPT_NOTHING_TO_COLLECT';
        }
    }
    async function powerTournamentRewards(report, token, context = {}) {
        const state = await availableRewardSource('POWER_TOURNAMENT_REWARDS', () => gameApi.call('powerTournament_getState'), report);
        if (token.stopped || state === 'SCRIPT_NOTHING_TO_COLLECT' || !state) return 'SCRIPT_NOTHING_TO_COLLECT';
        if (!Array.isArray(state.currentDayRewards) || !Number.isFinite(Number(state.currentDailyPoints))) return 'SCRIPT_NOTHING_TO_COLLECT';
        const claimed = context.powerTournamentRewards ??= new Set();
        let count = 0;
        for (const reward of state.currentDayRewards) {
            if (token.stopped) return;
            const id = Number(reward?.id), points = Number(reward?.points), key = `${state.id}:${id}`;
            if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(points) || points < 0 || points > Number(state.currentDailyPoints) || Number(reward?.isFarmed) !== 0 || claimed.has(key)) continue;
            const result = await availableRewardSource('POWER_TOURNAMENT_REWARDS', async () => { const response = await gameApi.call('powerTournament_dailyFarm', { id }); if (response?.success !== true) throw new Error('SCRIPT_API_ERROR'); return response; }, report);
            claimed.add(key);
            if (result !== 'SCRIPT_NOTHING_TO_COLLECT') report('SCRIPT_POWER_TOURNAMENT_COLLECTED', ++count);
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t, context) => powerTournamentRewards(r, t, context))(parameters, report, token, context);
}
