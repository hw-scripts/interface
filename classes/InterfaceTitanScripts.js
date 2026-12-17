class InterfaceTitanScripts {
    constructor(engine) { this.engine = engine; }
    get api() { return this.engine.api; }
    get battleCalculator() { return this.engine.battleCalculator; }
    async titanArenaRewards(report, token) {
        if (token.stopped) return;
        if (this.titanRewardRevision === this.engine.mutationRevision) return 'SCRIPT_NOTHING_TO_COLLECT';
        let rewards;
        try {
            rewards = await this.api.call('titanArenaFarmDailyReward');
        } catch (error) {
            if (error?.rpcErrorName === 'NotAvailable' &&
                (error.message === 'titan arena daily reward' || /^up-to-date titanArenaProgress for user #\d+$/.test(error.message)))
                { this.titanRewardRevision = this.engine.mutationRevision; return 'SCRIPT_NOTHING_TO_COLLECT'; }
            throw error;
        }
        if (!rewards || typeof rewards !== 'object' || Array.isArray(rewards)) throw new Error('SCRIPT_API_ERROR');
        this.titanRewardRevision = this.engine.mutationRevision;
        const count = Object.keys(rewards).length;
        if (count) this.engine.changed();
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
        report('SCRIPT_TITAN_ARENA_REWARDS_COLLECTED', count);
    }

    async titanArena(settings, report, token) {
        const tests = Number(settings.testBattles), retries = Number(settings.retryBattles);
        if (!Number.isSafeInteger(tests) || tests < 0 || tests > 100 ||
            !Number.isSafeInteger(retries) || retries < 0 || retries > 100) throw new Error('SCRIPT_UPGRADE_INVALID_LIMIT');
        let status = await this.api.call('titanArenaGetStatus');
        if (token.stopped) return;
        await this.titanArenaRewards(report, token);
        if (token.stopped || status?.status === 'disabled' || status?.status === 'peace_time') return;
        const teams = await this.api.call('teamGetAll');
        if (token.stopped) return;
        const titans = teams?.titan_arena;
        if (!Array.isArray(titans) || !titans.length) throw new Error('SCRIPT_TITAN_ARENA_NO_TEAM');
        this.battleCalculator.assertAvailable('get_titanClanPvp');
        let checked = false, unresolved = false;
        const calculate = async battle => {
            const result = await this.battleCalculator.calculate(battle, 'get_titanClanPvp');
            if (!result?.result || !Array.isArray(result.progress)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
            return result;
        };
        const wait = async (started, seconds) => {
            const until = started + Math.max(0, Number(seconds) || 0) * 1000;
            while (!token.stopped && performance.now() < until)
                await new Promise(resolve => setTimeout(resolve, Math.min(250, until - performance.now())));
        };
        while (!token.stopped) {
            if (!status || status.status === 'disabled' || status.status === 'peace_time') {
                await this.titanArenaRewards(report, token);
                return;
            }
            report('SCRIPT_TITAN_ARENA_TIER', status.tier);
            if (status.status === 'completed_tier') {
                status = await this.api.call('titanArenaCompleteTier'); this.engine.changed(); checked = false; continue;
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
                    status = await this.api.call('titanArenaCompleteTier'); this.engine.changed(); checked = false;
                } else status = await this.api.call('titanArenaGetStatus');
                continue;
            }
            if (checked) {
                await this.titanArenaRewards(report, token);
                if (unresolved) return 'SCRIPT_TITAN_ARENA_NO_WIN';
                return;
            }
            if (!status.rivals || typeof status.rivals !== 'object') throw new Error('SCRIPT_API_ERROR');
            const rivals = Object.keys(status.rivals).filter(id => Number(status.rivals[id].attackScore) < 250).reverse();
            for (const rivalId of rivals) {
                if (token.stopped) return;
                let started = performance.now();
                let response = await this.api.call('titanArenaStartBattle', { rivalId, titans });
                if (token.stopped) return;
                let battle = response?.battle;
                if (!battle) throw new Error('SCRIPT_API_ERROR');
                let calculated = await calculate(battle), possible = !!calculated.result.win;
                for (let n = 0; n < tests && !possible && !token.stopped; n++) {
                    const trial = structuredClone(battle);
                    trial.seed = Math.floor(Date.now() / 1000) + Math.floor(Math.random() * 1001);
                    if ((await calculate(trial)).result.win) possible = true;
                }
                let remaining = possible ? retries : 0;
                while (!calculated.result.win && remaining-- > 0 && !token.stopped) {
                    started = performance.now();
                    response = await this.api.call('titanArenaStartBattle', { rivalId, titans });
                    if (token.stopped) return;
                    if (!response?.battle) throw new Error('SCRIPT_API_ERROR');
                    calculated = await calculate(response.battle);
                }
                if (token.stopped) return;
                if (!calculated.result.win) {
                    unresolved = true;
                    report('SCRIPT_TITAN_ARENA_NO_WIN', rivalId);
                    continue;
                }
                await wait(started, calculated.waitSeconds);
                if (token.stopped) return;
                const result = await this.api.call('titanArenaEndBattle', { progress: calculated.progress, result: calculated.result, rivalId });
                this.engine.changed();
                report('SCRIPT_TITAN_ARENA_SCORE', `${rivalId}: ${result?.attackScore ?? 0}`);
            }
            if (token.stopped) return;
            checked = true;
            status = await this.api.call('titanArenaGetStatus');
        }
    }

}

