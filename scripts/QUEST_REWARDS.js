async parameters => {
    const { report, token, context, changed } = parameters;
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
            if (error?.rpcMethod === 'questFarm' && error?.rpcErrorName === 'NotEnough' && /^Quest #20000901 is not completed$/.test(message)) return 'SCRIPT_NOTHING_TO_COLLECT';
            if (/(^|[:\\])(NotAvailable|Already)$/.test(String(error?.rpcErrorName ?? ''))) return 'SCRIPT_NOTHING_TO_COLLECT';
            this.rewardFailures?.push({ section, error });
            console.warn('Reward source failed:', section, error);
            report('SCRIPT_REWARD_SOURCE_FAILED', `${section}: ${message || 'SCRIPT_API_ERROR'}`, { error });
            return 'SCRIPT_NOTHING_TO_COLLECT';
        }
    }
    async function allRewards(settings, report, token, context = {}) {
        if (!['collectDailyBonus', 'collectGuildPrestige', 'collectDailyOffers', 'collectQuests'].some(key => settings[key])) return 'SCRIPT_NOTHING_TO_COLLECT';
        let collected = false;
        if (settings.collectDailyBonus && !context.dailyChecked) {
            collected = await availableRewardSource('DAILY_BONUS', () => dailyBonus(token), report) === 'SCRIPT_DAILY_BONUS_COLLECTED';
            context.dailyChecked = true;
        }
        if (token.stopped) return;
        const claimedOffers = context.claimedOffers ??= new Set();
        const claimedShowcases = context.claimedShowcases ??= new Set();
        const claimedPrestige = context.claimedPrestige ??= new Set();
        const claimedQuests = context.claimedQuests ??= new Set();
        const unavailableQuests = context.unavailableQuests ??= new Set();
        let prestigeUnavailable = false;
        while (!token.stopped) {
            let advanced = false;
            if (settings.collectGuildPrestige && !prestigeUnavailable) {
                try {
                    const result = await gameApi.call('clan_prestigeFarmAllRewards');
                    const levels = [...(result?.farmedPrestigeLevels ?? []).map(id => `free:${id}`),
                        ...(result?.farmedPrestigeLevelsPaid ?? []).map(id => `paid:${id}`)];
                    if (levels.length) changed();
                    for (const level of levels) if (!claimedPrestige.has(level)) { claimedPrestige.add(level); advanced = true; }
                } catch (error) {
                    if (error?.message === 'Level reward not available' || /(^|[:\\])NotAvailable$/.test(String(error?.rpcErrorName ?? ''))) prestigeUnavailable = true;
                    if (error?.message !== 'Level reward not available' && !/(^|[:\\])NotAvailable$/.test(String(error?.rpcErrorName ?? ''))) { this.rewardFailures?.push({ section: 'CLAN_PRESTIGE', error }); console.warn('Reward source failed:', 'CLAN_PRESTIGE', error); report('SCRIPT_REWARD_SOURCE_FAILED', `CLAN_PRESTIGE: ${error?.message ?? 'SCRIPT_API_ERROR'}`, { error }); }
                }
            }
            if (token.stopped) return;
            if (settings.collectDailyOffers) {
                const offers = await availableRewardSource('DAILY_OFFERS', () => gameApi.call('specialOffer_getAll'), report);
                for (const offer of Object.values(offers === 'SCRIPT_NOTHING_TO_COLLECT' ? {} : offers ?? {})) {
                    if (token.stopped) return;
                    if (offer.offerType !== 'dailyReward' || offer.type !== 'reward' || !offer.reward || offer.freeRewardObtained === true || claimedOffers.has(String(offer.id))) continue;
                    try {
                        await gameApi.call('specialOffer_farmReward', { offerId: offer.id });
                        changed();
                        advanced = true;
                    } catch (error) {
                        if (error?.message !== 'Reward has been farmed' && !/(^|[:\\])(NotAvailable|Already)$/.test(String(error?.rpcErrorName ?? ''))) { this.rewardFailures?.push({ section: 'DAILY_OFFERS', error }); console.warn('Reward source failed:', 'DAILY_OFFERS', error); report('SCRIPT_REWARD_SOURCE_FAILED', `DAILY_OFFERS: ${error?.message ?? 'SCRIPT_API_ERROR'}`, { error }); }
                    }
                    claimedOffers.add(String(offer.id));
                }
                for (const offer of Object.values(offers === 'SCRIPT_NOTHING_TO_COLLECT' ? {} : offers ?? {})) {
                    if (token.stopped) return;
                    if (offer?.offerType !== 'saleShowcase' || !offer?.offerData?.refill || offer.id == null || claimedShowcases.has(String(offer.id))) continue;
                    if (Number(offer.endTime) > 0 && Number(offer.endTime) <= Date.now() / 1000) continue;
                    const info = await availableRewardSource('SALE_SHOWCASE', () => gameApi.call('saleShowcase_rewardInfo', { offerId: offer.id }), report);
                    if (token.stopped) return;
                    if (info === 'SCRIPT_NOTHING_TO_COLLECT') { claimedShowcases.add(String(offer.id)); continue; }
                    const nextRefill = Number(info?.nextRefill);
                    if (info?.nextRefill == null || !Number.isFinite(nextRefill) || nextRefill < 0 || nextRefill > Date.now() / 1000) continue;
                    const result = await availableRewardSource('SALE_SHOWCASE', () => gameApi.call('saleShowcase_farmReward', { offerId: offer.id }), report);
                    claimedShowcases.add(String(offer.id));
                    if (result !== 'SCRIPT_NOTHING_TO_COLLECT') { changed(); advanced = true; report('SCRIPT_SHOWCASE_COLLECTED', offer.id); }
                }
            }
            if (token.stopped) return;
            if (settings.collectQuests) {
                const before = claimedQuests.size;
                await availableRewardSource('QUEST_REWARDS', () => questRewards({ followChains: true }, report, token, undefined, claimedQuests, unavailableQuests), report);
                if (token.stopped) return;
                if (claimedQuests.size > before) { advanced = true; prestigeUnavailable = false; }
            }
            if (!advanced) break;
            collected = true;
        }
        if (!collected) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    async function dailyBonus(token) {
        const { availableToday, availableVip, currentDay } = await gameApi.call('dailyBonusGetInfo');
        if (token.stopped) return;
        if (!availableToday) return 'SCRIPT_DAILY_BONUS_ALREADY_COLLECTED';

        const library = theGame.lib;
        const day = library?.dailyBonusStatic?.[`${currentDay}_0_0`];
        const vipLevels = library?.level?.vip;
        if (!day || !vipLevels) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const user = await gameApi.call('userGetInfo');
        if (token.stopped) return;
        const vipLevel = Object.values(vipLevels).reduce((level, entry) =>
            Number(user.vipPoints) >= Number(entry.vipPoints) ? Math.max(level, Number(entry.level)) : level, 0);
        await gameApi.call('dailyBonusFarm', {
            vip: availableVip && vipLevel >= Number(day.vipLevelDouble) ? 1 : 0
        });
        changed();
        return 'SCRIPT_DAILY_BONUS_COLLECTED';
    }
    return ((settings, report, token, context) => allRewards(settings, report, token, context))(parameters, report, token, context);
}
