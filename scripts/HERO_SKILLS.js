async parameters => {
    const { report, token, context, changed } = parameters;
    async function upgradeHeroSkills(settings, report, token) {
        const skillLibrary = theGame.lib?.skill;
        if (!skillLibrary) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let controls;
        try { controls = JSON.parse(userStorage.get('heroSkills:order:controls') || '{}'); }
        catch { controls = {}; }
        let done = 0;
        let heroes = await getUnitData('hero');
        if (token.stopped) return;
        let savedOrder;
        try { savedOrder = JSON.parse(userStorage.get('heroSkills:order') || '[]'); } catch { savedOrder = []; }
        const ids = [...new Set([...(Array.isArray(savedOrder) ? savedOrder.map(Number) : []),
            ...Object.values(heroes).sort((a, b) => Number(b.power || 0) - Number(a.power || 0)).map(hero => Number(hero.id))])];
        let user = await gameApi.call('userGetInfo');
        if (token.stopped) return;
        while (!token.stopped) {
            const gold = Number(user?.gold), points = user?.refillable?.find(item => Number(item.id) === 2);
            if (!Number.isFinite(gold) || !points || !Number.isFinite(Number(points.amount))) throw new Error('SCRIPT_API_ERROR');
            if (Number(points.amount) < 1) break;
            let choice;
            for (const heroId of ids) {
                const hero = heroes?.[heroId];
                if (!hero || !hero.skills || !Number.isFinite(Number(hero.level))) continue;
                for (const [id, current] of Object.entries(hero.skills)) {
                    if (controls?.[heroId]?.[`skill:${id}`] === false) continue;
                    const tier = Number(skillLibrary[id]?.tier), level = Number(current);
                    if (!Number.isInteger(tier) || tier < 1 || tier > 4 || !Number.isInteger(level) || level < 0 ||
                        Number(hero.color) < [1, 2, 4, 7][tier - 1] || level >= Math.max(0, Number(hero.level) - [0, 0, 20, 40][tier - 1])) continue;
                    const price = Math.ceil(573 * level ** 0.9 + level ** 2.379);
                    if (Number.isFinite(price) && gold >= price) { choice = { heroId, tier, skillId: id, level }; break; }
                }
                if (choice) break;
            }
            if (!choice || token.stopped) break;
            await gameApi.call('heroUpgradeSkill', { heroId: choice.heroId, skill: choice.tier });
            changed();
            user = await gameApi.call('userGetInfo');
            theGame.syncSkillPoints(user?.refillable?.find(item => Number(item.id) === 2));
            if (token.stopped) return;
            const updated = await getUnitData('hero');
            if (token.stopped) return;
            if (Number(updated?.[choice.heroId]?.skills?.[choice.skillId]) <= choice.level ||
                !Number.isFinite(Number(updated?.[choice.heroId]?.skills?.[choice.skillId]))) throw new Error('SCRIPT_SKILLS_NOT_CONFIRMED');
            interfaceHeroes[choice.heroId]?.update(updated[choice.heroId]);
            heroes = updated;
            report('SCRIPT_SKILLS_UPGRADED', ++done);
        }
        if (!done) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((settings, report, token) => upgradeHeroSkills(settings, report, token))(parameters, report, token, context);
}
