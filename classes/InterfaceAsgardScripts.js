class InterfaceAsgardScripts {
    constructor(engine) { this.engine = engine; }
    get api() { return this.engine.api; }
    get battleCalculator() { return this.engine.battleCalculator; }
    async asgardMinions(report, token, changed) {
        const info = await this.api.call('clanRaid_getInfo');
        if (token.stopped) return;
        const teams = await this.api.call('teamGetAll');
        if (token.stopped) return;
        const favors = await this.api.call('teamGetFavor');
        if (token.stopped) return;
        const savedTeams = teams?.clanRaid_nodes;
        if (!Array.isArray(savedTeams) || !savedTeams.length || savedTeams.some(team => !Array.isArray(team) || team.length < 6))
            return 'SCRIPT_ASGARD_INCOMPLETE_TEAM';
        let attempts = Number(info?.attempts);
        if (!Number.isSafeInteger(attempts) || attempts < 0 || !info?.nodes) throw new Error('SCRIPT_API_ERROR');
        if (!attempts) return 'SCRIPT_NOTHING_TO_COLLECT';
        this.battleCalculator.assertAvailable('get_clanPvp');
        const lineups = savedTeams.map((team, battleIndex) => ({ data: {}, heroes: team.filter(id => id < 6000),
            pet: team.find(id => id >= 6000), battleIndex }));
        const heroes = new Set(lineups.flatMap(team => team.heroes).map(Number));
        const favor = Object.fromEntries(Object.entries(favors?.clanRaid_nodes ?? {}).filter(([hero]) => heroes.has(Number(hero))));
        for (const [nodeId, node] of Object.entries(info.nodes)) {
            if (token.stopped || !attempts) return;
            const now = Date.now() / 1000;
            if (!Array.isArray(node.teams) || !node.teams.length || node.teams.some(team => Number(team.points) !== 0) ||
                !(now > Number(node.timestamps?.start) && now < Number(node.timestamps?.end))) continue;
            if (node.teams.length > lineups.length) throw new Error('SCRIPT_ASGARD_INCOMPLETE_TEAM');
            const started = performance.now();
            const response = await this.api.call('clanRaid_startNodeBattles', { nodeId, teams: lineups.slice(0, node.teams.length), favor });
            if (token.stopped) return;
            if (!Array.isArray(response?.battles) || response.battles.length !== node.teams.length) throw new Error('SCRIPT_API_ERROR');
            const results = [];
            for (const [battleIndex, battle] of response.battles.entries()) {
                if (token.stopped) return;
                const calculated = await this.battleCalculator.calculate(battle, 'get_clanPvp');
                if (!calculated?.result || !Array.isArray(calculated.progress)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
                results.push({ battle, battleIndex, calculated });
            }
            const losing = results.some(entry => !entry.calculated.result.win);
            if (losing) {
                const progress = results[0].calculated.progress;
                for (const side of ['attackers', 'defenders']) {
                    const units = progress?.[0]?.[side]?.heroes;
                    if (!units || typeof units !== 'object') throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
                    for (const hero of Object.values(units)) {
                        hero.energy = 1 + Math.floor(Math.random() * 999);
                        if (hero.hp > 0) hero.hp = 1 + Math.floor(Math.random() * hero.hp);
                    }
                }
            }
            for (const entry of losing ? results.slice(0, 1) : results) {
                const until = started + Math.max(0, Number(entry.calculated.waitSeconds) || 0) * 1000;
                while (!token.stopped && performance.now() < until)
                    await new Promise(resolve => setTimeout(resolve, Math.min(250, until - performance.now())));
                if (token.stopped) return;
                try {
                    const result = await this.api.call('clanRaid_endNodeBattle', { nodeId: entry.battle?.result?.nodeId ?? nodeId,
                        battleIndex: entry.battleIndex, result: entry.calculated.result, progress: entry.calculated.progress });
                    if (result?.error && !(losing && result.reason === 'invalidBattle')) throw new Error(result.reason || 'SCRIPT_API_ERROR');
                    if (!losing) changed();
                    if (losing && !(result?.error && result.reason === 'invalidBattle')) throw new Error('SCRIPT_ASGARD_CANCEL_UNCONFIRMED');
                } catch (error) {
                    if (!(losing && /invalidBattle/i.test(String(error?.message)))) throw error;
                }
            }
            if (!losing) attempts--;
            report(losing ? 'SCRIPT_ASGARD_CANCELLED' : 'SCRIPT_ASGARD_NODE_DONE', nodeId);
        }
    }

}

