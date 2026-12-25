class InterfaceCampaignScripts {
    constructor(engine) { this.engine = engine; }
    get api() { return this.engine.api; }
    get battleCalculator() { return this.engine.battleCalculator; }
    async campaign(settings, report, token, changed) {
        const text = String(settings.missions ?? '').trim();
        if (!/^\d+\s*:\s*\d+(?:\s*,\s*\d+\s*:\s*\d+)*$/.test(text)) throw new Error('SCRIPT_CAMPAIGN_INVALID');
        const missions = text.split(',').map(part => part.split(':').map(value => Number(value.trim())));
        if (missions.some(([id, count]) => !Number.isSafeInteger(id) || id <= 0 || !Number.isSafeInteger(count) || count <= 0)) throw new Error('SCRIPT_CAMPAIGN_INVALID');
        let args;
        let missionState;
        if (settings.raidCampaign) {
            missionState = await this.api.call('missionGetAll');
            if (token.stopped) return;
        }
        if (!settings.raidCampaign) {
            this.battleCalculator.assertAvailable('get_pve');
            const teams = await this.api.call('teamGetAll');
            if (token.stopped) return;
            const favors = await this.api.call('teamGetFavor');
            if (token.stopped) return;
            if (!Array.isArray(teams?.mission) || !teams.mission.some(id => Number(id) > 0 && Number(id) < 6000)) throw new Error('SCRIPT_CAMPAIGN_NO_TEAM');
            args = { heroes: teams.mission.filter(id => Number(id) < 6000), favor: favors?.mission ?? {} };
            const pet = teams.mission.find(id => Number(id) >= 6000);
            if (pet != null) args.pet = pet;
        }
        for (const [id, count] of missions) {
            if (token.stopped) return;
            if (settings.raidCampaign) {
                const definition = this.engine.game.lib?.mission?.[id];
                if (!definition) throw new Error(`Mission data unavailable: ${id}`);
                if (Number(definition.isHeroic) === 1) {
                    const state = Object.values(missionState ?? {}).find(mission => Number(mission?.id) === id);
                    if (!state) throw new Error(`Mission state unavailable: ${id}`);
                    const times = Math.min(count, Math.max(0, 3 - (Number(state.triesSpent) || 0)));
                    if (times > 0) {
                        await this.api.call('missionRaid', { id, times });
                        changed();
                        state.triesSpent = (Number(state.triesSpent) || 0) + times;
                        report('SCRIPT_CAMPAIGN_DONE', `${id}: ${times}`);
                    }
                    continue;
                }
                let remaining = count;
                while (remaining >= 10 && !token.stopped) {
                    const times = 10;
                    await this.api.call('missionRaid', { id, times });
                    changed();
                    remaining -= times;
                    report('SCRIPT_CAMPAIGN_DONE', `${id}: ${count - remaining}`);
                }
                continue;
            }
            for (let i = 0; i < count && !token.stopped; i++) {
                const started = performance.now();
                const battle = await this.api.call('missionStart', { ...args, id });
                if (token.stopped) return;
                const calculated = await this.battleCalculator.calculate(battle, 'get_pve');
                if (token.stopped) return;
                if (!calculated?.result || !Array.isArray(calculated.progress)) throw new Error('SCRIPT_BATTLE_UNAVAILABLE');
                const until = started + Math.max(0, Number(calculated.waitSeconds) || 0) * 1000;
                let shown;
                while (!token.stopped && performance.now() < until) {
                    const seconds = Math.ceil((until - performance.now()) / 1000);
                    if (seconds !== shown) { report('SCRIPT_BATTLE_WAIT', `${id}: ${seconds}`); shown = seconds; }
                    await new Promise(resolve => setTimeout(resolve, Math.min(250, until - performance.now())));
                }
                if (token.stopped) return;
                await this.api.call('missionEnd', { id, result: calculated.result, progress: calculated.progress });
                changed();
                report('SCRIPT_CAMPAIGN_DONE', `${id}: ${i + 1}/${count}`);
            }
        }
    }

}

