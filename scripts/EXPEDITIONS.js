async parameters => {
    const { report, token, context, changed } = parameters;
    async function expeditions(settings, report, token) {
        const slots = theGame.lib?.expedition?.slot;
        if (!slots) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        if (token.stopped || (!settings.collect && !settings.send)) return;
        let collected = false;
        let expeditions = await gameApi.call('expeditionGet');
        if (settings.collect) {
            for (const expedition of Object.values(expeditions)) {
                if (token.stopped) return;
                if (slots[expedition.slotId]?.type === 'video') continue;
                if (expedition.status == 2 && expedition.endTime && Date.now() / 1000 > expedition.endTime) {
                    await gameApi.call('expeditionFarm', { expeditionId: expedition.id });
                    collected = true;
                    changed();
                    report('SCRIPT_EXPEDITION_COLLECTED', expedition.id);
                }
            }
        }
        if (!settings.send || token.stopped) return;
        if (collected) expeditions = await gameApi.call('expeditionGet');
        const pending = Object.values(expeditions).filter(e => e.status == 1 &&
            slots[e.slotId] && slots[e.slotId].type !== 'video');
        if (token.stopped || !pending.length) return;
        const heroes = await getUnitData('hero');
        const used = new Set(Object.values(expeditions).filter(e => e.status != 1).flatMap(e => e.heroes || []));
        let available = Object.values(heroes).filter(hero => hero.power > 0 && !used.has(hero.id))
            .map(hero => ({ id: hero.id, power: hero.power * (hero.id == 63 && hero.color >= 16 ? 3 : 1) }))
            .sort((a, b) => a.power - b.power);
        for (const expedition of pending.sort((a, b) => b.power - a.power)) {
            if (token.stopped) return;
            const selected = [];
            for (let count = 0; count < 5; count++) {
                const sum = selected.reduce((total, hero) => total + hero.power, 0);
                const need = Math.round((expedition.power - sum) / (5 - selected.length));
                const hero = available.find(hero => !selected.includes(hero) && hero.power > need);
                if (hero) selected.push(hero);
            }
            if (selected.length !== 5 || selected.reduce((sum, hero) => sum + hero.power, 0) < expedition.power) continue;
            const ids = selected.map(hero => hero.id);
            await gameApi.call('expeditionSendHeroes', { expeditionId: expedition.id, heroes: ids });
            changed();
            available = available.filter(hero => !ids.includes(hero.id));
            report('SCRIPT_EXPEDITION_SENT', expedition.id);
        }
    }
    return ((settings, report, token) => expeditions(settings, report, token))(parameters, report, token, context);
}
