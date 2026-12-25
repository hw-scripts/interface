class InterfaceTitanArena {
    constructor(engine) { this.engine = engine; }
    get api() { return this.engine.api; }
    async run({ report, token }) {
        const source = (flag, action) => this.engine.rewards.source(flag, action, report);
        if (!token.stopped) await source('collectHallOfFame', () => this.hallOfFame(report, token));
        const daily = () => source('collectTitanArena', () => this.dailyRewards(report, token));
        if (!token.stopped) await daily();
        if (token.stopped || !this.engine.rewards.settings.runRaids) return;
        const revision = () => this.engine.rewards.revision('titanArenaFarmDailyReward');
        const before = revision();
        const result = await source('runRaids', () => this.raids(report, token));
        if (!token.stopped && before !== revision()) await daily();
        return result;
    }

    async hallOfFame(report, token) {
        const trophies = await this.api.call('hallOfFameGetTrophies');
        if (!trophies || typeof trophies !== 'object') throw new Error('SCRIPT_API_ERROR');
        let count = 0;
        for (const [week, trophy] of Object.entries(trophies)) {
            const trophyId = Number(week);
            if (!Number.isSafeInteger(trophyId) || trophyId <= 0 || !trophy) continue;
            for (const rewardType of ['champion', 'clan']) {
                if (token.stopped) return;
                const field = rewardType + 'Reward';
                const farmed = trophy[field + 'Farmed'] ?? false;
                if (![false, 0, '0'].includes(farmed) || !Object.keys(trophy[field] ?? {}).length) continue;
                const reward = await this.api.call('hallOfFameFarmTrophyReward', { trophyId, rewardType });
                if (!reward || typeof reward !== 'object' || !Object.keys(reward).length)
                    throw new Error('SCRIPT_API_ERROR');
                this.engine.changed();
                count++;
            }
        }
        if (count) report('SCRIPT_TITAN_ARENA_REWARDS_COLLECTED', count);
    }

    async dailyRewards(report, token) {
        if (token.stopped) return;
        const rewards = await this.api.call('titanArenaFarmDailyReward');
        if (rewards === undefined) return;
        if (!rewards || typeof rewards !== 'object' || Array.isArray(rewards) ||
            Object.values(rewards).some(item => !(Number(item?.coin?.[18]) >= 0)))
            throw new Error('SCRIPT_API_ERROR');
        const count = Object.keys(rewards).length;
        if (count) this.engine.changed();
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
        report('SCRIPT_TITAN_ARENA_REWARDS_COLLECTED', count);
    }

    async raids(report, token) {
        let status = await this.api.call('titanArenaGetStatus');
        if (token.stopped || status?.status === 'disabled' || status?.status === 'peace_time') return;
        const teams = await this.api.call('teamGetAll');
        if (token.stopped) return;
        const titans = teams?.titan_arena;
        if (!Array.isArray(titans) || !titans.length) throw new Error('SCRIPT_TITAN_ARENA_NO_TEAM');
        const calculator = await this.engine.calculator();
        if (token.stopped) return;
        calculator.assertAvailable('get_titanClanPvp');
        const calculate = async battle => {
            const result = await calculator.calculate(battle, 'get_titanClanPvp');
            if (!result?.result || !Array.isArray(result.progress)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
            return result;
        };
        while (!token.stopped) {
            if (!status || status.status === 'disabled' || status.status === 'peace_time') {
                return;
            }
            report('SCRIPT_TITAN_ARENA_TIER', status.tier);
            if (status.status === 'completed_tier') {
                status = await this.api.call('titanArenaCompleteTier'); this.engine.changed(); continue;
            }
            if (status.canRaid) {
                const raid = await this.api.call('titanArenaStartRaid', { titans });
                if (token.stopped) return;
                if (!raid?.attackers || !raid.rivals || !Object.keys(raid.rivals).length) throw new Error('SCRIPT_API_ERROR');
                const results = {};
                const rivals = Object.entries(raid.rivals);
                for (const [index, [id, rival]] of rivals.entries()) {
                    if (token.stopped) return;
                    report('SCRIPT_TITAN_ARENA_CALCULATING', `${index + 1}/${rivals.length}`);
                    const calculated = await calculate({ attackers: raid.attackers, defenders: [rival.team], seed: rival.seed, typeId: id });
                    if (token.stopped) return;
                    results[id] = { progress: calculated.progress, result: calculated.result };
                }
                report('SCRIPT_TITAN_ARENA_FINISHING');
                const response = await this.api.call('titanArenaEndRaid', { results });
                this.engine.changed();
                if (token.stopped) return;
                const scores = response?.results;
                if (!scores || !Object.keys(scores).length) throw new Error('SCRIPT_API_ERROR');
                if (Object.values(scores).every(value => Number(value.attackScore) >= 250)) {
                    status = await this.api.call('titanArenaCompleteTier'); this.engine.changed();
                } else return 'SCRIPT_TITAN_ARENA_MANUAL_FINISH';
                continue;
            }
            return 'SCRIPT_TITAN_ARENA_MANUAL_FINISH';
        }
    }

}
