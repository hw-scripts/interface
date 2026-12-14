async parameters => {
    const { report, token, context, changed } = parameters;
    function canPatron(pet, heroId) {
        const unlockColor = Number(theGame.lib?.rule?.petFavorUnlockColor);
        const definition = theGame.lib?.pet?.[pet?.id];
        // Color is the promotion rank. No separate level/star unlock is present
        // in the captured rules; require a summoned, valid pet, not invented thresholds.
        return Boolean(pet && Number.isInteger(Number(pet.id))
            && Number.isInteger(Number(pet.level)) && Number(pet.level) > 0
            && Number.isInteger(Number(pet.star)) && Number(pet.star) > 0
            && Number.isFinite(unlockColor) && unlockColor > 0
            && Number.isInteger(Number(pet.color)) && Number(pet.color) >= unlockColor
            && Array.isArray(definition?.favorHeroes)
            && definition.favorHeroes.some(id => Number(id) === Number(heroId)));
    }
    async function outland(settings, report, token) {
        const interrupted = userStorage.get('outland:pendingBattle');
        if (interrupted !== null) {
            const error = new Error('SCRIPT_BOSS_INTERRUPTED');
            error.rpcRequest = interrupted;
            throw error;
        }
        let { bosses } = await gameApi.call('bossGetAll');
        if (settings.battles && Object.values(bosses).some(boss => !boss.mayRaid)) {
            this.battleCalculator.assertAvailable('get_boss');
            const teams = await gameApi.call('teamGetAll');
            const favors = await gameApi.call('teamGetFavor');
            const pets = new Map(Object.values(await gameApi.call('pet_getAll') ?? {}).map(pet => [Number(pet.id), pet]));
            const owned = settings.autoTeam ? await gameApi.call('heroGetAll') : null;
            for (const boss of Object.values(bosses)) {
                if (token.stopped) return;
                if (boss.mayRaid) continue;
                const key = `boss_${boss.id}`;
                const team = teams?.[key];
                let heroes;
                if (settings.autoTeam) {
                    const allowed = theGame.lib?.boss?.list?.[boss.id]?.recommendedHeroes;
                    if (!Array.isArray(allowed) || !allowed.length) {
                        report('SCRIPT_BOSS_NO_RULES', boss.id);
                        continue;
                    }
                    const candidates = new Set(allowed.map(Number));
                    heroes = [...new Map(Object.values(owned ?? {})
                        .filter(hero => candidates.has(Number(hero.id)) && Number(hero.power) > 0)
                        .map(hero => [Number(hero.id), hero])).values()]
                        .sort((a, b) => Number(b.power) - Number(a.power) || Number(a.id) - Number(b.id))
                        .slice(0, 5).map(hero => Number(hero.id));
                } else heroes = Array.isArray(team) ? team.filter(id => Number.isInteger(id) && id > 0 && id < 6000) : [];
                if (!heroes.length) { report('SCRIPT_BOSS_NO_TEAM', boss.id); continue; }
                const favor = {};
                const patrons = new Set();
                for (const mapping of [favors?.[key], ...(settings.autoTeam ? Object.values(favors ?? {}) : [])]) {
                    for (const hero of heroes) {
                        const patron = Number(mapping?.[hero]);
                        if (!favor[hero] && canPatron(pets.get(patron), hero) && !patrons.has(patron)) {
                            favor[hero] = patron;
                            patrons.add(patron);
                        }
                    }
                }
                const args = { bossId: boss.id, heroes, favor };
                const pet = Array.isArray(team) ? team.find(id => Number.isInteger(id) && id >= 6000) : undefined;
                if (pet != null && pets.has(pet)) args.pet = pet;
                report('SCRIPT_BOSS_TEAM', `${boss.id}: ${heroes.join(', ')}`);
                report('SCRIPT_BOSS_ATTACK', boss.id);
                const started = performance.now();
                userStorage.set('outland:pendingBattle', JSON.stringify({ bossId: boss.id, startedAt: Date.now(), args }));
                const battle = await gameApi.call('bossAttack', args);
                if (token.stopped) return;
                const calculated = await this.battleCalculator.calculate(battle, 'get_boss');
                if (token.stopped) return;
                if (!calculated?.result || !Array.isArray(calculated.progress)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
                const waitUntil = started + Math.max(0, Number(calculated.waitSeconds) || 0) * 1000;
                const timerId = Symbol();
                let shown;
                while (performance.now() < waitUntil && !token.stopped) {
                    const seconds = Math.ceil((waitUntil - performance.now()) / 1000);
                    if (seconds !== shown) {
                        report('SCRIPT_BOSS_WAIT', `${boss.id}: ${seconds}`, { id: timerId, pending: true });
                        shown = seconds;
                    }
                    if (!token.stopped) await new Promise(resolve => setTimeout(resolve, Math.min(250, waitUntil - performance.now())));
                }
                if (shown != null) report(token.stopped ? 'SCRIPT_STOPPED' : 'SCRIPT_BOSS_WAIT',
                    token.stopped ? boss.id : `${boss.id}: 0`, { id: timerId, pending: false });
                if (token.stopped) return;
                await gameApi.call('bossEndBattle', { result: calculated.result, progress: calculated.progress });
                userStorage.remove('outland:pendingBattle');
                report(calculated.result.win ? 'SCRIPT_BOSS_WON' : 'SCRIPT_BOSS_LOST', boss.id);
            }
            if (token.stopped) return;
            ({ bosses } = await gameApi.call('bossGetAll'));
        }
        for (const boss of Object.values(bosses)) {
            if (token.stopped) return;
            let raided = false;
            if (settings.raid && boss.mayRaid) {
                await gameApi.call('bossRaid', { bossId: boss.id });
                raided = true;
                report('SCRIPT_BOSS_RAIDED', boss.id);
            }
            if (token.stopped) return;
            if (settings.openChests && (raided || boss.chestId == 1)) {
                await gameApi.call('bossOpenChest', { bossId: boss.id, amount: 1, starmoney: 0 });
                report('SCRIPT_BOSS_CHEST', boss.id);
            }
        }
    }
    return ((settings, report, token) => outland(settings, report, token))(parameters, report, token, context);
}
