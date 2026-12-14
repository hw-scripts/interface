async parameters => {
    const { report, token, context, changed } = parameters;
    async function battlePassRewards(report, token, context = {}) {
        const claimed = context.battlePassRewards ??= new Set();
        const definitions = theGame.lib?.battlePass?.level;
        if (!definitions) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const regular = await gameApi.call('battlePass_getInfo');
        if (token.stopped) return;
        const special = await gameApi.call('battlePass_getSpecial');
        if (token.stopped) return;
        const passes = [{ ...regular?.battlePass, regular: true }, ...Object.values(special ?? {})];
        let count = 0;
        for (const pass of passes) {
            if (token.stopped) return;
            if (!pass?.id) continue;
            const levels = Object.values(definitions).filter(level => level.battlePass == pass.id)
                .sort((a, b) => Number(a.level) - Number(b.level));
            if (!levels.length) continue;
            const last = levels[levels.length - 1];
            const exp = Number(pass.exp);
            if (!Number.isFinite(exp)) continue;
            let actual = Math.max(0, ...levels.filter(level => exp >= Number(level.experience)).map(level => Number(level.level)));
            if (exp > Number(last.experience) && Number(last.experienceByLevel) > 0)
                actual = Number(last.level) + Math.floor((exp - Number(last.experience)) / Number(last.experienceByLevel));
            if (!Number.isSafeInteger(actual) || actual < 0) throw new Error('SCRIPT_API_ERROR');
            for (let number = 1; number <= actual; number++) {
                const def = number >= Number(last.level) ? last : levels.find(level => Number(level.level) === number);
                if (!def) continue;
                for (const free of [true, false]) {
                    if (token.stopped) return;
                    const claimKey = `${pass.id}:${number}:${free}`;
                    if (!free && !pass.ticket || pass.rewards?.[number]?.[free ? 'free' : 'paid'] || claimed.has(claimKey)) continue;
                    const reward = free ? def.freeReward : def.paidReward;
                    if (!reward || reward.buff || reward.fragmentHero || reward.bundleHeroReward) continue;
                    const args = { level: number, free };
                    if (!pass.regular) args.id = pass.id;
                    await gameApi.call('battlePass_farmReward', args);
                    changed();
                    claimed.add(claimKey);
                    report('SCRIPT_BATTLE_PASS_COLLECTED', ++count);
                }
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t, c) => battlePassRewards(r, t, c))(parameters, report, token, context);
}
