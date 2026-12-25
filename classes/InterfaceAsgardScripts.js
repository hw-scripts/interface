class InterfaceAsgardScripts {
    constructor(engine) { this.engine = engine; }
    get api() { return this.engine.api; }
    get battleCalculator() { return this.engine.battleCalculator; }

    lineups(indices, settings, savedTeams, ownedHeroes, ownedPets) {
        const count = indices.length;
        if (settings.autoTeam) {
            if (ownedHeroes.length < count * 5 || ownedPets.length < count) return null;
            const groups = Array.from({ length: count }, (_, index) => ({ heroes: [], power: Number(ownedPets[index].power) }));
            for (const hero of ownedHeroes.slice(0, count * 5)) {
                const group = groups.filter(item => item.heroes.length < 5).sort((a, b) => a.power - b.power)[0];
                group.heroes.push(Number(hero.id));
                group.power += Number(hero.power);
            }
            return groups.map((group, index) => ({ data: {}, heroes: group.heroes,
                pet: Number(ownedPets[index].id), battleIndex: indices[index] }));
        }
        if (indices.some(index => !Array.isArray(savedTeams?.[index]) || savedTeams[index].length < 6)) return null;
        return indices.map(battleIndex => ({ data: {}, heroes: savedTeams[battleIndex].filter(id => id < 6000),
            pet: savedTeams[battleIndex].find(id => id >= 6000), battleIndex }));
    }

    async waitBattle(started, nodeId, report, token) {
        const until = started + 7000;
        let shown;
        while (!token.stopped && performance.now() < until) {
            const seconds = Math.ceil((until - performance.now()) / 1000);
            if (seconds !== shown) { report('SCRIPT_ASGARD_WAIT', seconds, { asgardPart: 'wait' }); shown = seconds; }
            await new Promise(resolve => setTimeout(resolve, Math.min(250, until - performance.now())));
        }
    }

    async cancelBattle(nodeId, entry) {
        const progress = structuredClone(entry.calculated.progress);
        for (const side of ['attackers', 'defenders']) {
            const units = progress?.[0]?.[side]?.heroes;
            if (!units || typeof units !== 'object') throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
            for (const hero of Object.values(units)) {
                hero.energy = 1 + Math.floor(Math.random() * 999);
                if (hero.hp > 0) hero.hp = 1 + Math.floor(Math.random() * hero.hp);
            }
        }
        try {
            const result = await this.api.call('clanRaid_endNodeBattle', { nodeId, battleIndex: entry.battleIndex,
                result: entry.calculated.result, progress });
            if (!(result?.error && result.reason === 'invalidBattle')) throw new Error('SCRIPT_ASGARD_CANCEL_UNCONFIRMED');
        } catch (error) {
            const response = error?.rpcResponse?.results?.find(item => item.ident === 'body')?.result?.response;
            if (!(error?.rpcMethod === 'clanRaid_endNodeBattle' && response?.reason === 'invalidBattle' ||
                /invalidBattle/i.test(String(error?.message)))) throw error;
        }
    }

    damageFraction(battle, calculated) {
        if (calculated.result.win) return 1;
        if (!Array.isArray(battle.defenders) || battle.defenders.length !== 1 || calculated.progress.length !== 1)
            throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
        const before = battle.defenders[0], after = calculated.progress[0]?.defenders?.heroes;
        if (!before || !after || typeof after !== 'object') throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
        let initial = 0, remaining = 0;
        for (const [id, unit] of Object.entries(before)) {
            const hp = Number(unit?.state?.hp);
            if (!Number.isFinite(hp) || hp < 0) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
            const current = after[id] == null ? 0 : Number(after[id].hp);
            if (!Number.isFinite(current) || current < 0) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
            initial += hp;
            remaining += Math.min(hp, current);
        }
        if (!(initial > 0)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
        return (initial - remaining) / initial;
    }

    async asgardMinions(report, token, changed, settings) {
        const counter = { cancelled: 0 };
        const originalReport = report;
        report = (key, value, options = {}) => originalReport(key, value, { ...options, asgardCancelled: counter.cancelled });
        let info = await this.api.call('clanRaid_getInfo');
        if (token.stopped) return;
        const teams = settings.autoTeam ? null : await this.api.call('teamGetAll');
        if (token.stopped) return;
        const favors = await this.api.call('teamGetFavor');
        if (token.stopped) return;
        const savedTeams = teams?.clanRaid_nodes;
        if (!settings.autoTeam && (!Array.isArray(savedTeams) || !savedTeams.length || savedTeams.some(team => !Array.isArray(team) || team.length < 6)))
            return 'SCRIPT_ASGARD_INCOMPLETE_TEAM';
        if (info?.attempts == null || !Number.isSafeInteger(Number(info.attempts)) || Number(info.attempts) < 0 || !info?.nodes)
            throw new Error('SCRIPT_API_ERROR');
        if (!Number(info.attempts)) return 'SCRIPT_NOTHING_TO_COLLECT';
        const trials = Number(settings.testBattles);
        if (settings.breakthrough && (!Number.isSafeInteger(trials) || trials < 1 || trials > 100))
            throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        this.battleCalculator.assertAvailable('get_clanPvp');
        let ownedHeroes, ownedPets;
        if (settings.autoTeam) {
            ownedHeroes = Object.values(await this.engine.getUnitData('hero')).filter(hero => Number(hero.power) > 0)
                .sort((a, b) => Number(b.power) - Number(a.power) || Number(a.id) - Number(b.id));
            if (token.stopped) return;
            ownedPets = Object.values(await this.engine.getUnitData('pet')).filter(pet => Number(pet.power) > 0)
                .sort((a, b) => Number(b.power) - Number(a.power) || Number(a.id) - Number(b.id));
            if (token.stopped) return;
        }
        const estimates = new Map();
        const available = node => {
            const now = Date.now() / 1000;
            return Array.isArray(node?.teams) && node.teams.length &&
                now > Number(node.timestamps?.start) && now < Number(node.timestamps?.end);
        };
        const openNode = async (nodeId, node) => {
            const indices = [];
            for (const [index, team] of node.teams.entries()) {
                if (team?.points == null || team?.victoryPoints == null) throw new Error('SCRIPT_API_ERROR');
                const points = Number(team.points), maximum = Number(team.victoryPoints);
                if (!Number.isFinite(points) || !Number.isFinite(maximum) || points < 0 || maximum <= 0)
                    throw new Error('SCRIPT_API_ERROR');
                if (points < maximum) indices.push(index);
            }
            if (!indices.length) return null;
            const lineups = this.lineups(indices, settings, savedTeams, ownedHeroes, ownedPets);
            if (!lineups) {
                report(settings.autoTeam ? 'SCRIPT_ASGARD_AUTO_INCOMPLETE' : 'SCRIPT_ASGARD_INCOMPLETE_TEAM', nodeId);
                return null;
            }
            const heroes = new Set(lineups.flatMap(team => team.heroes).map(Number));
            const favor = Object.fromEntries(Object.entries(favors?.clanRaid_nodes ?? {}).filter(([hero]) => heroes.has(Number(hero))));
            report('SCRIPT_ASGARD_BATTLE', nodeId, { asgardPart: 'start' });
            const started = performance.now();
            const response = await this.api.call('clanRaid_startNodeBattles', { nodeId: Number(nodeId), teams: lineups, favor });
            if (token.stopped) return null;
            if (!response?.battles || typeof response.battles !== 'object') throw new Error('SCRIPT_API_ERROR');
            const battles = Object.entries(response.battles).map(([index, battle]) => ({ battleIndex: Number(index), battle }));
            if (battles.length !== indices.length || battles.some(entry => !indices.includes(entry.battleIndex) || !entry.battle))
                throw new Error('SCRIPT_API_ERROR');
            const raidId = battles[0].battle.result?.raidId;
            if (raidId != null) {
                const key = `LIB_CLAN_RAID_NODE_${raidId}_${nodeId}`;
                const name = this.engine.translate(key);
                if (name && name !== key) report('SCRIPT_ASGARD_BATTLE', name, { asgardPart: 'name' });
            }
            const results = [];
            for (const entry of battles) {
                if (token.stopped) return null;
                const calculated = await this.battleCalculator.calculate(entry.battle, 'get_clanPvp');
                if (typeof calculated?.result?.win !== 'boolean' || !Array.isArray(calculated.progress)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
                results.push({ ...entry, calculated });
            }
            return { started, results };
        };
        const refreshAfterAttack = async previous => {
            const next = await this.api.call('clanRaid_getInfo');
            if (token.stopped) return;
            if (!next?.nodes || next.attempts == null || !Number.isSafeInteger(Number(next.attempts)) || Number(next.attempts) < 0 || Number(next.attempts) >= previous)
                throw new Error('SCRIPT_API_ERROR');
            info = next;
        };
        const submit = async (nodeId, opened) => {
            for (const entry of opened.results) {
                await this.waitBattle(opened.started, nodeId, report, token);
                if (token.stopped) return;
                const result = await this.api.call('clanRaid_endNodeBattle', { nodeId: Number(nodeId), battleIndex: entry.battleIndex,
                    result: entry.calculated.result, progress: entry.calculated.progress });
                report('SCRIPT_ASGARD_ATTACK_DONE', `${entry.battleIndex + 1}: ${result.win ? '+' : '−'} ${result.points}`, { asgardPart: 'result' });
                changed();
            }
            const previous = Number(info.attempts);
            await refreshAfterAttack(previous);
        };
        const probe = async (nodeId, node) => {
            const opened = await openNode(nodeId, node);
            if (!opened || token.stopped) return;
            if (opened.results.every(entry => entry.calculated.result.win)) {
                await submit(nodeId, opened);
                estimates.delete(nodeId);
                return;
            }
            if (settings.breakthrough) {
                let predicted = 0, wins = 0;
                for (const entry of opened.results) {
                    const team = node.teams[entry.battleIndex];
                    let fraction = settings.estimateDamage ? this.damageFraction(entry.battle, entry.calculated) : Number(Boolean(entry.calculated.result.win));
                    wins += Number(Boolean(entry.calculated.result.win));
                    for (let n = 1; n < trials && !token.stopped; n++) {
                        report('SCRIPT_OPTION_TESTBATTLES', `${n + 1}/${trials}`, { asgardPart: 'status' });
                        const trial = structuredClone(entry.battle);
                        trial.seed = Math.floor(Date.now() / 1000) + Math.floor(Math.random() * 1001);
                        const result = await this.battleCalculator.calculate(trial, 'get_clanPvp');
                        if (typeof result?.result?.win !== 'boolean' || !Array.isArray(result.progress)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
                        wins += Number(Boolean(result.result.win));
                        fraction += settings.estimateDamage ? this.damageFraction(trial, result) : Number(Boolean(result.result.win));
                    }
                    predicted += (Number(team.victoryPoints) - Number(team.points)) * fraction / trials;
                }
                if (token.stopped) return;
                estimates.set(nodeId, { signature: JSON.stringify(node.teams), score: predicted });
                report('SCRIPT_ASGARD_ESTIMATE', `${Math.round(wins * 100 / (trials * opened.results.length))}% / ${predicted.toFixed(1)}`, { asgardPart: 'estimate' });
            }
            await this.waitBattle(opened.started, nodeId, report, token);
            if (token.stopped) return;
            await this.cancelBattle(Number(nodeId), opened.results[0]);
            counter.cancelled++;
            report('SCRIPT_ASGARD_CANCEL_COUNT', counter.cancelled, { asgardPart: 'cancel' });
        };

        const nodes = Object.entries(info.nodes);
        if (settings.strongFirst) nodes.sort((a, b) => (b[1].teams?.length ?? 0) - (a[1].teams?.length ?? 0));
        for (const [nodeId] of nodes) {
            if (token.stopped || !Number(info.attempts)) return;
            const node = info.nodes[nodeId];
            if (available(node)) await probe(nodeId, node);
        }
        if (!settings.breakthrough || token.stopped || !Number(info.attempts)) return;
        while (!token.stopped && Number(info.attempts) > 0 && estimates.size) {
            const current = await this.api.call('clanRaid_getInfo');
            if (token.stopped) return;
            if (!current?.nodes || current.attempts == null || !Number.isSafeInteger(Number(current.attempts)) || Number(current.attempts) < 0)
                throw new Error('SCRIPT_API_ERROR');
            info = current;
            if (!Number(info.attempts)) return;
            let refresh = false;
            for (const [nodeId, estimate] of estimates) {
                const node = info.nodes[nodeId];
                if (!available(node) || node.teams.every(team => Number(team.points) >= Number(team.victoryPoints))) {
                    estimates.delete(nodeId);
                    continue;
                }
                if (estimate.signature !== JSON.stringify(node.teams)) {
                    estimates.delete(nodeId);
                    await probe(nodeId, node);
                    refresh = true;
                    break;
                }
            }
            if (refresh) continue;
            const best = [...estimates.entries()].sort((a, b) => b[1].score - a[1].score)[0];
            if (!best) return;
            const [nodeId] = best;
            while (!token.stopped && Number(info.attempts) > 0) {
                const node = info.nodes[nodeId];
                if (!available(node) || node.teams.every(team => Number(team.points) >= Number(team.victoryPoints))) break;
                const opened = await openNode(nodeId, node);
                if (!opened || token.stopped) break;
                await submit(nodeId, opened);
            }
            estimates.delete(nodeId);
        }
    }
}
