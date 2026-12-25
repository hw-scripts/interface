async parameters => {
    const { report, token, context, changed } = parameters;
    async function tower(settings, report, token) {
        let info = await gameApi.call('towerGetInfo');
        if (!info?.floor) throw new Error('SCRIPT_TOWER_UNAVAILABLE');
        if (token.stopped) return;
        const alreadyFinished = Number(info.floorNumber) >= 50 && info.floorType === 'chest' &&
            info.floor.chests.some(chest => chest.opened);
        if (info.mayFullSkip && Number(info.teamLevel) === 130 && Number(info.floorNumber) === 1) {
            info = await gameApi.call('towerFullSkip', { isFree: true });
            if (token.stopped) return;
            if (!info?.floor) throw new Error('SCRIPT_TOWER_UNAVAILABLE');
            report('SCRIPT_TOWER_FAST_COLLECTED');
        }
        const inventory = settings.collectRewards || (!alreadyFinished && settings.buyBuffs)
            ? await gameApi.call('inventoryGet') : null;
        let skulls = inventory?.coin?.[7] || 0;
        let heroes, teams, favors, gameSelection, preferred;
        const update = response => {
            skulls += (response?.reward?.coin?.[7] || 0) + (response?.skullReward?.coin?.[7] || 0);
            info = response?.tower || response;
        };
        let finished = false;
        // Each iteration makes one floor transition; guard against unchanged server state.
        for (let step = 0; step < 160 && !token.stopped; step++) {
            const floor = Number(info.floorNumber);
            report('SCRIPT_TOWER_FLOOR', floor);
            const opened = info.floorType === 'chest' && info.floor.chests.some(chest => chest.opened);
            if (floor >= 50 && opened) { finished = true; break; }
            if (info.mayFullSkip && Number(info.teamLevel) === 130) {
                if (info.floorType === 'chest' && !opened) {
                    await gameApi.call('towerOpenChest', { num: 2 });
                    if (floor >= 50) { finished = true; break; }
                }
                update(await gameApi.call('towerNextChest'));
                continue;
            }
            if (info.floorType === 'chest') {
                if (!opened) await gameApi.call('towerOpenChest', { num: 2 });
                if (floor >= 50) { finished = true; break; }
            } else if (info.floorType === 'buff') {
                if (settings.buyBuffs) {
                    const costs = [0, 1, 6, 16, 40, 1, 6, 16, 40, 1, 6, 16, 40];
                    for (const buff of info.floor) {
                        if (token.stopped) return;
                        if (buff.id > 0 && buff.id <= 12 && costs[buff.id] <= skulls) {
                            await gameApi.call('towerBuyBuff', { buffId: buff.id });
                            skulls -= costs[buff.id];
                        }
                    }
                }
            } else if (info.floorType === 'battle') {
                if (floor <= Number(info.maySkipFloor)) {
                    update(await gameApi.call('towerSkipFloor'));
                    continue;
                }
                if (info.floor.state != 2) {
                    if (!settings.battles) return 'SCRIPT_TOWER_NEEDS_BATTLE';
                    if (!heroes) {
                        heroes = Object.values(await getUnitData('hero')).sort((a, b) => b.power - a.power);
                        if (token.stopped) return;
                        teams = await gameApi.call('teamGetAll');
                        if (token.stopped) return;
                        favors = await gameApi.call('teamGetFavor');
                        if (token.stopped) return;
                        let savedTeam;
                        try { savedTeam = JSON.parse(userStorage.get('tower:lastWinningTeam')); } catch {}
                        gameSelection = JSON.stringify([teams?.tower, favors?.tower]);
                        preferred = savedTeam?.gameSelection === gameSelection ? savedTeam.heroes : teams?.tower;
                    }
                    const living = heroes.filter(hero => {
                        const state = info.states?.heroes?.[hero.id];
                        return !state?.isDead && !(state?.hp != null && Number(state.hp) <= 0);
                    });
                    const available = new Set(living.map(hero => Number(hero.id)));
                    const selected = [...new Set((preferred || []).map(Number))].filter(id => available.has(id)).slice(0, 5);
                    // Fill only missing slots; never displace a living member of the chosen team.
                    for (const hero of living) {
                        if (selected.length >= 5) break;
                        if (!selected.includes(Number(hero.id))) selected.push(Number(hero.id));
                    }
                    if (!selected.length) throw new Error('SCRIPT_TOWER_NO_HEROES');
                    this.battleCalculator.assertAvailable();
                    const queue = [selected];
                    const seen = new Set([selected.slice().sort((a, b) => a - b).join(',')]);
                    let accepted;
                    let won = false;
                    // Bound the search on large rosters. Each attempt is sequential and cancellable.
                    for (let attempt = 0; attempt < queue.length && attempt < 80; attempt++) {
                        if (token.stopped) return;
                        const lineup = queue[attempt];
                        const favor = Object.fromEntries(Object.entries(favors.tower || {})
                            .filter(([hero]) => lineup.includes(Number(hero))));
                        const args = { heroes: lineup, favor };
                        const pet = teams.tower?.filter(id => id >= 6000).pop();
                        if (pet) args.pet = pet;
                        const started = performance.now();
                        const battle = await gameApi.call('towerStartBattle', args);
                        if (token.stopped) return;
                        const calculated = await this.battleCalculator.calculate(battle, 'get_tower');
                        if (token.stopped) return;
                        const victory = calculated.result.win !== false && Number(calculated.result.stars) > 0;
                        won ||= victory;
                        const finalStates = calculated.progress?.[calculated.progress.length - 1]?.attackers?.heroes;
                        const endangered = finalStates ? lineup.filter(id => !finalStates[id]
                            || finalStates[id].isDead || Number(finalStates[id].hp) <= 0) : [];
                        if (victory && (!settings.avoidDeaths || (Number(calculated.result.stars) >= 3 && !endangered.length))) {
                            accepted = { lineup, calculated, started };
                            break;
                        }
                        if (!settings.avoidDeaths) break;
                        // Prefer replacing predicted casualties while retaining everyone else.
                        for (const id of endangered.length ? endangered : lineup) {
                            for (const hero of living) {
                                const replacement = Number(hero.id);
                                if (lineup.includes(replacement)) continue;
                                const candidate = lineup.map(member => member === id ? replacement : member);
                                const key = candidate.slice().sort((a, b) => a - b).join(',');
                                if (seen.has(key)) continue;
                                seen.add(key);
                                queue.push(candidate);
                            }
                        }
                    }
                    if (!accepted) {
                        if (!won) throw new Error('SCRIPT_TOWER_BATTLE_LOST');
                        return 'SCRIPT_TOWER_UNSAFE_BATTLE';
                    }
                    const { lineup, calculated, started } = accepted;
                    const end = started + calculated.waitSeconds * 1000;
                    let shown;
                    while (!token.stopped && performance.now() < end) {
                        const seconds = Math.ceil((end - performance.now()) / 1000);
                        if (seconds !== shown) { report('SCRIPT_BATTLE_WAIT', `${floor}: ${seconds}`); shown = seconds; }
                        await new Promise(resolve => setTimeout(resolve, Math.min(250, end - performance.now())));
                    }
                    if (token.stopped) return;
                    const result = await gameApi.call('towerEndBattle', { result: calculated.result, progress: calculated.progress });
                    preferred = lineup;
                    userStorage.set('tower:lastWinningTeam', JSON.stringify({ heroes: lineup, gameSelection }));
                    skulls += result?.reward?.coin?.[7] || 0;
                }
            } else throw new Error('SCRIPT_TOWER_UNKNOWN_FLOOR');
            if (token.stopped) return;
            update(await gameApi.call('towerNextFloor'));
        }
        if (!finished && !token.stopped) throw new Error('SCRIPT_TOWER_LIMIT');
        if (settings.collectRewards && !token.stopped) {
            if (!alreadyFinished) info = await gameApi.call('towerGetInfo');
            const points = Object.keys(info.pointRewards || {}).filter(point => Number(point) <= Number(info.points) && !info.pointRewards[point]);
            if (points.length) await gameApi.call('tower_farmPointRewards', { points });
            if (skulls > 0) await gameApi.call('tower_farmSkullReward');
        }
    }
    return ((settings, report, token) => tower(settings, report, token))(parameters, report, token, context);
}
