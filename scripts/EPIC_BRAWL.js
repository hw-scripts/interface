async ({ token, report, changed }) => {
    const teams = await gameApi.call('teamGetAll');
    if (token.stopped) return;
    const favors = await gameApi.call('teamGetFavor');
    if (token.stopped) return;
    const user = await gameApi.call('userGetInfo');
    if (token.stopped) return;
    const attempts = Number(user?.refillable?.find(item => Number(item.id) === 52)?.amount);
    if (!Number.isSafeInteger(attempts) || attempts < 0) throw new Error('SCRIPT_API_ERROR');
    if (!attempts) return 'SCRIPT_NOTHING_TO_COLLECT';
    const heroes = Array.isArray(teams?.epic_brawl);
    const team = heroes ? teams.epic_brawl : teams?.epic_brawl_titan;
    if (!Array.isArray(team) || !team.length) throw new Error('SCRIPT_CAMPAIGN_NO_TEAM');
    const args = heroes ? { units: team.filter(id => Number(id) < 1000),
        pet: team.filter(id => Number(id) > 6000).pop(), favor: favors?.epic_brawl } : { units: team, favor: {} };
    const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
    const calculator = new Calculator(theGame);
    const config = heroes ? 'get_clanPvp' : 'get_titanPvpManual';
    calculator.assertAvailable(config);
    for (let done = 0; done < attempts && !token.stopped;) {
        await gameApi.call('epicBrawl_getEnemy');
        if (token.stopped) return;
        const started = await gameApi.call('epicBrawl_startBattle', args);
        if (token.stopped) return;
        if (!started?.battle) throw new Error('SCRIPT_API_ERROR');
        const calculated = await calculator.calculate(started.battle, config);
        if (token.stopped) return;
        if (!calculated?.result || !Array.isArray(calculated.progress)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
        await gameApi.call('epicBrawl_endBattle', { progress: calculated.progress, result: calculated.result });
        changed();
        report('SCRIPT_RESOURCE_OPENED', ++done);
        if (token.stopped) return;
        const streak = await gameApi.call('epicBrawl_getWinStreak');
        if (token.stopped) return;
        if (streak && streak.progress != null && streak.nextStage != null && streak.progress === streak.nextStage) {
            await gameApi.call('epicBrawl_farmWinStreak');
            changed();
        }
    }
}
