async parameters => {
    const { report, token, context, changed } = parameters;
    async function mail(settings, report, token, rewardFilter = reward => Boolean(reward && Object.keys(reward).length), collected = new Set()) {
        const result = await gameApi.call('mailGetAll');
        if (token.stopped) return;
        const now = Date.now() / 1000;
        const letterIds = Object.values(result?.letters ?? {}).filter(letter => {
            if (!letter?.reward || !Object.keys(letter.reward).length) return false;
            const expires = Number(letter.availableUntil);
            if (expires && expires <= now) return false;
            return rewardFilter(letter.reward)
                || settings.collectExpiring && expires > now && expires - now < 86400;
        }).map(letter => Number(letter.id)).filter(id => Number.isSafeInteger(id) && !collected.has(id));
        if (!letterIds.length) return 'SCRIPT_NOTHING_TO_COLLECT';
        await gameApi.call('mailFarm', { letterIds });
        changed();
        letterIds.forEach(id => collected.add(id));
        report('SCRIPT_MAIL_COLLECTED', letterIds.length);
    }
    async function questRewards(settings, report, token, rewardFilter = reward => Boolean(reward && Object.keys(reward).length), collected = new Set(), unavailable = new Set()) {
        let passes;
        // Confirmed by Runner HAR: these quests can hold rewards while state is 1.
        const accumulatedGuildQuests = new Set([20000182, 20000185, 20000186, 20000188, 20000189, 20000191, 20000901, 20000902]);
        do {
            const quests = await gameApi.call('questGetAll');
            if (token.stopped) return;
            const ready = Object.values(quests ?? {}).filter(quest => (quest.state == 2
                || quest.state == 1 && accumulatedGuildQuests.has(Number(quest.id)) && Number(quest.farmCount) > 0)
                && !collected.has(`${quest.id}:${quest.createTime ?? ''}:${quest.farmCount ?? 0}`) && !unavailable.has(`${quest.id}:${quest.createTime ?? ''}:${quest.farmCount ?? 0}`) && rewardFilter(quest.reward));
            const eligible = [];
            for (const quest of ready) {
                const questId = Number(quest.id);
                if (!Number.isSafeInteger(questId) || questId >= 20010100 && questId < 14e8) continue;
                if (quest.reward?.battlePassExp && !theGame.lib?.quest?.special?.[questId]) {
                    const library = theGame.lib;
                    const info = library?.quest?.battlePass?.[questId];
                    const chain = library?.battlePass?.questChain?.[info?.chain];
                    if (!chain) continue;
                    if (!passes) {
                        const regular = await gameApi.call('battlePass_getInfo');
                        if (token.stopped) return;
                        const special = await gameApi.call('battlePass_getSpecial');
                        if (token.stopped) return;
                        passes = { [regular.id]: regular.battlePass, ...special };
                    }
                    const pass = passes[chain.battlePass];
                    if (!pass) continue;
                    const now = Date.now() / 1000;
                    if (pass.startDate > now || pass.endDate < now) continue;
                    if (chain.requirement?.battlePassTicket && !pass.ticket) continue;
                    const level = Math.max(0, ...Object.values(library.battlePass.level ?? {})
                        .filter(entry => entry.battlePass == chain.battlePass && pass.exp >= entry.experience)
                        .map(entry => Number(entry.level)));
                    if (chain.requirement?.battlePassLevel && level < chain.requirement.battlePassLevel) continue;
                }
                eligible.push(quest);
            }
            if (!eligible.length) break;
            const claimKey = quest => `${quest.id}:${quest.createTime ?? ''}:${quest.farmCount ?? 0}`;
            const nonClan = eligible.filter(quest => Number(quest.id) < 1e6);
            if (nonClan.length) {
                if (token.stopped) return;
                const result = await availableRewardSource('QUEST_REWARDS', () => gameApi.call('quest_farmNonClan', { questIds: nonClan.map(quest => Number(quest.id)) }), report);
                if (result === 'SCRIPT_NOTHING_TO_COLLECT') {
                    for (const quest of nonClan) {
                        if (token.stopped) return;
                        const single = await availableRewardSource('QUEST_REWARDS', () => gameApi.call('quest_farmNonClan', { questIds: [Number(quest.id)] }), report);
                        if (single === 'SCRIPT_NOTHING_TO_COLLECT') unavailable.add(claimKey(quest));
                        else { changed(); collected.add(claimKey(quest)); report('SCRIPT_QUESTS_COLLECTED', collected.size); }
                    }
                } else { changed(); nonClan.forEach(quest => collected.add(claimKey(quest))); report('SCRIPT_QUESTS_COLLECTED', collected.size); }
            }
            for (const quest of eligible.filter(quest => Number(quest.id) >= 1e6)) {
                if (token.stopped) return;
                const questId = Number(quest.id);
                const result = await availableRewardSource('QUEST_REWARDS', () =>
                    questId >= 2e7 && questId < 14e8 && questId !== 20000181 && !accumulatedGuildQuests.has(questId)
                        ? gameApi.call('quest_questsFarm', { questIds: [questId] }) : gameApi.call('questFarm', { questId }), report);
                if (result === 'SCRIPT_NOTHING_TO_COLLECT') unavailable.add(claimKey(quest));
                else { changed(); collected.add(claimKey(quest)); report('SCRIPT_QUESTS_COLLECTED', collected.size); }
            }
        } while (settings.followChains !== false && !token.stopped);
        if (!collected.size) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    async function availableRewardSource(section, action, report) {
        try { return await action(); }
        catch (error) {
            const message = String(error?.message ?? '');
            if (/(^|[:\\])(NotAvailable|Already)$/.test(String(error?.rpcErrorName ?? ''))) return 'SCRIPT_NOTHING_TO_COLLECT';
            this.rewardFailures?.push({ section, error });
            console.warn('Reward source failed:', section, error);
            report('SCRIPT_REWARD_SOURCE_FAILED', `${section}: ${message || 'SCRIPT_API_ERROR'}`, { error });
            return 'SCRIPT_NOTHING_TO_COLLECT';
        }
    }
    async function collectDungeonCards(report, token) {
        const hasCards = reward => Number(reward?.consumable?.[81]) > 0;
        await mail({ collectExpiring: false }, report, token, hasCards);
        if (token.stopped) return;
        await questRewards({ followChains: true }, report, token, hasCards);
    }
    const Dungeon = await Loader.loadClass('InterfaceDungeon');
    const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
    return new Dungeon(gameApi, new Calculator(theGame), (report, token) => collectDungeonCards(report, token), changed)
        .run(parameters, report, token);
}
