class InterfaceRewards {
    constructor({ api, game, storage, bridge, revision, changed }) {
        Object.assign(this, { api, game, storage, bridge, revision, changed });
        this.actions = 0;
    }

    collected() {
        this.actions++;
        this.changed();
    }

    async source(section, action, report) {
        const flags = Array.isArray(section) ? section : [section];
        const enabled = flags.filter(key => !this.settings || this.settings[key] === true);
        if (!enabled.length) return 'SCRIPT_NOTHING_TO_COLLECT';
        try { return await action(); }
        catch (error) {
            const message = String(error?.message ?? '');
            if (message === 'Reward has been farmed' || message === 'Level reward not available') return 'SCRIPT_NOTHING_TO_COLLECT';
            if (error?.rpcMethod === 'questFarm' && error?.rpcErrorName === 'NotEnough' && /^Quest #20000901 is not completed$/.test(message)) return 'SCRIPT_NOTHING_TO_COLLECT';
            if (/(^|[:\\])(NotAvailable|Already)$/.test(String(error?.rpcErrorName ?? ''))) return 'SCRIPT_NOTHING_TO_COLLECT';
            const rewardFlag = this.settings && enabled.length === 1 ? enabled[0] : undefined;
            if (rewardFlag) this.settings[rewardFlag] = false;
            console.warn('Reward source failed:', section, error);
            report('SCRIPT_REWARD_SOURCE_FAILED', `${enabled.join(', ')}: ${message || 'SCRIPT_API_ERROR'}`, { error, rewardFlag, rewardSource: true });
            return 'SCRIPT_NOTHING_TO_COLLECT';
        }
    }

    async mail(report, token, rewardFilter = reward => Boolean(reward && Object.keys(reward).length), collected = new Set()) {
        const result = await this.api.call('mailGetAll');
        if (token.stopped) return;
        const now = Date.now() / 1000;
        const letterIds = Object.values(result?.letters ?? {}).filter(letter => {
            if (!letter?.reward || !Object.keys(letter.reward).length) return false;
            const expires = Number(letter.availableUntil);
            if (expires && expires <= now) return false;
            return rewardFilter(letter.reward);
        }).map(letter => Number(letter.id)).filter(id => Number.isSafeInteger(id) && !collected.has(id));
        if (!letterIds.length) return 'SCRIPT_NOTHING_TO_COLLECT';
        await this.api.call('mailFarm', { letterIds });
        this.collected();
        letterIds.forEach(id => collected.add(id));
        report('SCRIPT_MAIL_COLLECTED', letterIds.length);
    }

    async questRewards(report, token, rewardFilter = reward => Boolean(reward && Object.keys(reward).length), collected = new Set(), unavailable = new Set()) {
        // Confirmed by Runner HAR: these quests can hold rewards while state is 1.
        const accumulatedGuildQuests = new Set([20000182, 20000185, 20000186, 20000188, 20000189, 20000191, 20000901, 20000902]);
        do {
            let passes;
            const quests = await this.api.call('questGetAll');
            if (token.stopped) return;
            const ready = Object.values(quests ?? {}).filter(quest => (quest.state == 2
                || quest.state == 1 && accumulatedGuildQuests.has(Number(quest.id)) && Number(quest.farmCount) > 0)
                && !collected.has(`${quest.id}:${quest.createTime ?? ''}:${quest.farmCount ?? 0}`) && !unavailable.has(`${quest.id}:${quest.createTime ?? ''}:${quest.farmCount ?? 0}`) && rewardFilter(quest.reward));
            const eligible = [];
            for (const quest of ready) {
                const questId = Number(quest.id);
                if (!Number.isSafeInteger(questId) || questId >= 20010100 && questId < 14e8) continue;
                if (quest.reward?.battlePassExp && !this.game.lib?.quest?.special?.[questId]) {
                    const library = this.game.lib;
                    const info = library?.quest?.battlePass?.[questId];
                    const chain = library?.battlePass?.questChain?.[info?.chain];
                    if (!chain) continue;
                    if (!passes) {
                        const regular = await this.api.call('battlePass_getInfo');
                        if (token.stopped) return;
                        const special = await this.api.call('battlePass_getSpecial');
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
                const result = await this.source('collectQuests', () => this.api.call('quest_farmNonClan', { questIds: nonClan.map(quest => Number(quest.id)) }), report);
                if (this.settings?.collectQuests === false) return;
                if (result === 'SCRIPT_NOTHING_TO_COLLECT') {
                    for (const quest of nonClan) {
                        if (token.stopped) return;
                        const single = await this.source('collectQuests', () => this.api.call('quest_farmNonClan', { questIds: [Number(quest.id)] }), report);
                        if (this.settings?.collectQuests === false) return;
                        if (single === 'SCRIPT_NOTHING_TO_COLLECT') unavailable.add(claimKey(quest));
                        else { this.collected(); collected.add(claimKey(quest)); report('SCRIPT_QUESTS_COLLECTED', collected.size); }
                    }
                } else { this.collected(); nonClan.forEach(quest => collected.add(claimKey(quest))); report('SCRIPT_QUESTS_COLLECTED', collected.size); }
            }
            for (const quest of eligible.filter(quest => Number(quest.id) >= 1e6)) {
                if (token.stopped) return;
                const questId = Number(quest.id);
                const result = await this.source('collectQuests', () =>
                    questId >= 2e7 && questId < 14e8 && questId !== 20000181 && !accumulatedGuildQuests.has(questId)
                        ? this.api.call('quest_questsFarm', { questIds: [questId] }) : this.api.call('questFarm', { questId }), report);
                if (this.settings?.collectQuests === false) return;
                if (result === 'SCRIPT_NOTHING_TO_COLLECT') unavailable.add(claimKey(quest));
                else { this.collected(); collected.add(claimKey(quest)); report('SCRIPT_QUESTS_COLLECTED', collected.size); }
            }
        } while (!token.stopped);
        if (!collected.size) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async collectDungeonCards(report, token) {
        const hasCards = reward => Number(reward?.consumable?.[81]) > 0;
        await this.mail(report, token, hasCards);
        if (!token.stopped) await this.questRewards(report, token, hasCards);
    }

    async dailyBonus(token) {
        const { availableToday, availableVip, currentDay } = await this.api.call('dailyBonusGetInfo');
        if (token.stopped) return;
        if (!availableToday) return 'SCRIPT_DAILY_BONUS_ALREADY_COLLECTED';

        const library = this.game.lib;
        const day = library?.dailyBonusStatic?.[`${currentDay}_0_0`];
        const vipLevels = library?.level?.vip;
        if (!day || !vipLevels) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return;
        const vipLevel = Object.values(vipLevels).reduce((level, entry) =>
            Number(user.vipPoints) >= Number(entry.vipPoints) ? Math.max(level, Number(entry.level)) : level, 0);
        await this.api.call('dailyBonusFarm', {
            vip: availableVip && vipLevel >= Number(day.vipLevelDouble) ? 1 : 0
        });
        this.collected();
        return 'SCRIPT_DAILY_BONUS_COLLECTED';
    }

    async dailyFreeGift(kind, report, token, context = {}) {
        const claimed = context.dailyGifts ??= new Set();
        if (claimed.has(kind)) return 'SCRIPT_NOTHING_TO_COLLECT';
        const subscription = kind === 'subscription';
        const info = await this.api.call(subscription ? 'subscriptionGetInfo' : 'zeppelinGiftGet');
        if (token.stopped) return;
        const available = subscription ? info?.dailyReward?.availableFarm : info?.available;
        if (!available) return 'SCRIPT_NOTHING_TO_COLLECT';
        await this.api.call(subscription ? 'subscriptionFarm' : 'zeppelinGiftFarm');
        this.collected();
        claimed.add(kind);
        report('SCRIPT_FREE_GIFT_COLLECTED');
    }

    async sendGuildGifts(report, token) {
        const available = await this.api.call('clanGetAvailableDailyGifts');
        if (token.stopped) return;
        if (!Array.isArray(available?.giftUids)) throw new Error('SCRIPT_API_ERROR');
        if (!available.giftUids.length) return 'SCRIPT_NOTHING_TO_COLLECT';
        const sent = await this.api.call('clanSendDailyGifts');
        if (!Array.isArray(sent)) throw new Error('SCRIPT_API_ERROR');
        if (!sent.length) return 'SCRIPT_NOTHING_TO_COLLECT';
        this.collected();
        report('SCRIPT_GUILD_GIFTS_SENT', sent.length);
    }

    async grandCoins(report, token, context) {
        const claimed = context.simpleGifts ??= new Set();
        if (claimed.has('grand')) return 'SCRIPT_NOTHING_TO_COLLECT';
        if (token.stopped) return;
        const result = await this.api.call('grandFarmCoins');
        claimed.add('grand');
        const amount = Number(result?.reward?.coin?.[2] ?? 0);
        if (!(amount > 0)) return 'SCRIPT_NOTHING_TO_COLLECT';
        this.collected();
        report('SCRIPT_FREE_GIFT_AMOUNT', amount);
    }

    async offerGifts(report, token, context = {}) {
        const claimed = context.offerGifts ??= new Set();
        const offers = await this.api.call('specialOffer_getAll');
        if (token.stopped) return;
        let count = 0;
        for (const offer of Object.values(offers ?? {})) {
            if (token.stopped) return;
            if (offer?.type !== 'reward' || offer.freeRewardObtained || !offer.reward || offer.id == null || claimed.has(String(offer.id))) continue;
            await this.api.call('offerFarmReward', { offerId: offer.id });
            this.collected();
            claimed.add(String(offer.id));
            report('SCRIPT_OFFER_GIFTS_COLLECTED', ++count);
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async battlePassRewards(report, token, context = {}) {
        const claimed = context.battlePassRewards ??= new Set();
        const definitions = this.game.lib?.battlePass?.level;
        if (!definitions) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const regular = await this.api.call('battlePass_getInfo');
        if (token.stopped) return;
        const special = await this.api.call('battlePass_getSpecial');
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
                    await this.api.call('battlePass_farmReward', args);
                    this.collected();
                    claimed.add(claimKey);
                    report('SCRIPT_BATTLE_PASS_COLLECTED', ++count);
                }
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async powerTournamentRewards(report, token, context = {}) {
        const state = await this.source('collectPowerTournament', () => this.api.call('powerTournament_getState'), report);
        if (token.stopped || state === 'SCRIPT_NOTHING_TO_COLLECT' || !state) return 'SCRIPT_NOTHING_TO_COLLECT';
        if (!Array.isArray(state.currentDayRewards) || !Number.isFinite(Number(state.currentDailyPoints))) return 'SCRIPT_NOTHING_TO_COLLECT';
        const claimed = context.powerTournamentRewards ??= new Set();
        let count = 0;
        for (const reward of state.currentDayRewards) {
            if (token.stopped) return;
            const id = Number(reward?.id), points = Number(reward?.points), key = `${state.id}:${id}`;
            if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(points) || points < 0 || points > Number(state.currentDailyPoints) || Number(reward?.isFarmed) !== 0 || claimed.has(key)) continue;
            const result = await this.source('collectPowerTournament', async () => {
                const response = await this.api.call('powerTournament_dailyFarm', { id });
                if (response?.success !== true) throw new Error('SCRIPT_API_ERROR');
                return response;
            }, report);
            if (this.settings?.collectPowerTournament === false) return;
            claimed.add(key);
            if (result !== 'SCRIPT_NOTHING_TO_COLLECT') { this.collected(); report('SCRIPT_POWER_TOURNAMENT_COLLECTED', ++count); }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async freeOfferStages(offers, report, token, context) {
        const claimed = context.offerStages ??= new Set();
        if (token.stopped) return;
        let count = 0;
        for (const offer of Object.values(offers ?? {})) {
            if (token.stopped) return;
            if (offer?.offerType !== 'stagesOffer' || Number(offer.farmedStage) !== -1 || offer.id == null || claimed.has(String(offer.id)) || !Array.isArray(offer.offerData?.stages)) continue;
            claimed.add(String(offer.id));
            for (const stage of offer.offerData.stages) {
                if (token.stopped) return;
                if (!stage || stage.billingId) break;
                await this.api.call('specialOffer_farmReward', { offerId: offer.id });
                this.collected();
                report('SCRIPT_STAGE_OFFERS_COLLECTED', ++count);
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async community(report, token) {
        const result = await this.bridge.get('https://community.hero-wars.com/api/posts/published?page=1');
        if (token.stopped) return;
        const posts = result?.data;
        if (!Array.isArray(posts)) throw new Error('SCRIPT_API_ERROR');
        let processed;
        try { processed = JSON.parse(this.storage.get('communityBonusGiftIds') || '[]'); } catch { processed = []; }
        const done = new Set(Array.isArray(processed) ? processed.map(String) : []);
        const candidates = [];
        for (const post of posts) for (const block of post.attributes?.body ?? []) {
            const doc = new DOMParser().parseFromString(String(block?.data?.text ?? ''), 'text/html');
            for (const link of doc.querySelectorAll('a[href]')) {
                try {
                    const url = new URL(link.href);
                    if (url.protocol === 'https:' && (url.searchParams.has('gift_id') ||
                        (url.hostname === 'herowars.me' && /bonus|gift|energy|claim|free box/i.test(doc.body.textContent || '')))) candidates.push(url);
                } catch { /* Ignore malformed links. */ }
            }
        }
        let claimed = 0, attempted = 0;
        const seen = new Set();
        for (const url of candidates) {
            if (token.stopped || attempted >= 10) break;
            let id = url.searchParams.get('gift_id');
            if (!id && url.hostname === 'herowars.me') {
                try {
                    const resolved = await this.bridge.get(url.href, { includeFinalUrl: true });
                    id = new URL(resolved.finalUrl).searchParams.get('gift_id');
                } catch (error) { console.warn('Unable to resolve Community bonus link', error); continue; }
            }
            if (token.stopped) break;
            if (!id || done.has(id) || seen.has(id)) continue;
            seen.add(id);
            attempted++;
            await this.api.call('registration', { user: { referrer: {} }, giftId: id },
                { cookie: window?.NXAppInfo?.session_id || null });
            done.add(id);
            this.storage.set('communityBonusGiftIds', JSON.stringify([...done].slice(-200)));
            this.collected();
            claimed++;
            report('SCRIPT_COMMUNITY_GIFTS_COLLECTED', `${claimed}/${candidates.length}`, { logOnly: true });
        }
        if (!token.stopped) {
            report('SCRIPT_COMMUNITY_GIFTS_COLLECTED', `${claimed}/${candidates.length}`);
        }
    }

    async newYear(report, token) {
        if (token.stopped) return;
        const response = await this.api.call('newYearGiftGet', { type: 0 });
        if (!Array.isArray(response?.gifts)) throw new Error('SCRIPT_API_ERROR');
        let opened = 0;
        for (const gift of response.gifts) {
            if (token.stopped) return;
            if (Number(gift?.opened) !== 0) continue;
            if (gift.id == null) throw new Error('SCRIPT_API_ERROR');
            await this.api.call('newYearGiftOpen', { giftId: gift.id });
            this.collected();
            report('SCRIPT_NEW_YEAR_GIFT_OPENED', ++opened);
        }
        if (!opened) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async atriumRefill(report, token, context) {
        const claimed = context.simpleGifts ??= new Set();
        if (claimed.has('atrium') || token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
        const result = await this.api.call('gacha_refill', { ident: 'heroGacha' });
        claimed.add('atrium');
        const amount = Number(result?.coin?.[38] ?? 0);
        if (!(amount > 0)) return 'SCRIPT_NOTHING_TO_COLLECT';
        this.collected();
        report('SCRIPT_FREE_GIFT_AMOUNT', amount);
    }

    async atriumRewards(report, token) {
        const info = await this.api.call('gacha_getInfo', { ident: 'heroGacha' });
        if (token.stopped) return;
        const openings = info?.openings;
        if (!openings || !Number.isFinite(Number(openings.count)) || !Number.isFinite(Number(openings.next)))
            throw new Error('SCRIPT_API_ERROR');
        if (Number(openings.count) < Number(openings.next)) return 'SCRIPT_NOTHING_TO_COLLECT';
        const result = await this.api.call('gacha_farmOpenings', { ident: 'heroGacha' });
        if (!result?.farmed || typeof result.farmed !== 'object' || Array.isArray(result.farmed)) throw new Error('SCRIPT_API_ERROR');
        if (!Object.keys(result.farmed).length) return 'SCRIPT_NOTHING_TO_COLLECT';
        this.collected();
        report('SCRIPT_FREE_GIFT_COLLECTED');
    }

    async prestige(context) {
        const claimed = context.claimedPrestige ??= new Set();
        const result = await this.api.call('clan_prestigeFarmAllRewards');
        const levels = [...(result?.farmedPrestigeLevels ?? []).map(id => 'free:' + id),
            ...(result?.farmedPrestigeLevelsPaid ?? []).map(id => 'paid:' + id)];
        if (levels.some(id => !claimed.has(id))) this.collected();
        levels.forEach(id => claimed.add(id));
    }

    async specialOffers(settings, report, token, context) {
        const offers = await this.api.call('specialOffer_getAll');
        if (token.stopped) return;
        const claimed = context.claimedOffers ??= new Set();
        const showcases = context.claimedShowcases ??= new Set();
        if (settings.collectStages)
            await this.source('collectStages', () => this.freeOfferStages(offers, report, token, context), report);
        for (const offer of Object.values(offers ?? {})) {
            if (token.stopped) return;
            if (offer?.id == null) continue;
            const id = String(offer.id);
            if (settings.collectDailyOffers && offer.offerType === 'dailyReward' && offer.type === 'reward' &&
                offer.reward && offer.freeRewardObtained !== true && !claimed.has(id)) {
                claimed.add(id);
                await this.source('collectDailyOffers', async () => {
                    await this.api.call('specialOffer_farmReward', { offerId: offer.id });
                    this.collected();
                }, report);
            }
            if (!settings.collectShowcases || offer.offerType !== 'saleShowcase' || !offer.offerData?.refill ||
                showcases.has(id) || Number(offer.endTime) > 0 && Number(offer.endTime) <= Date.now() / 1000) continue;
            showcases.add(id);
            await this.source('collectShowcases', async () => {
                const info = await this.api.call('saleShowcase_rewardInfo', { offerId: offer.id });
                const next = Number(info?.nextRefill);
                if (token.stopped || info?.nextRefill == null || !Number.isFinite(next) || next < 0 || next > Date.now() / 1000) return;
                await this.api.call('saleShowcase_farmReward', { offerId: offer.id });
                this.collected();
                report('SCRIPT_SHOWCASE_COLLECTED', offer.id);
            }, report);
        }
    }

    async run(settings) {
        const { report, token, context = {} } = settings;
        this.settings = settings;
        const collect = async (flag, action) => {
            if (!token.stopped) await this.source(flag, action, report);
        };
        await collect('collectCommunity', () => this.community(report, token));
        await collect('collectNewYear', () => this.newYear(report, token));
        if (!context.dailyChecked) await collect('collectDailyBonus', async () => {
            const result = await this.dailyBonus(token);
            context.dailyChecked = true;
            if (result === 'SCRIPT_DAILY_BONUS_COLLECTED') report(result);
        });
        await collect('collectSubscription', () => this.dailyFreeGift('subscription', report, token, context));
        await collect('collectZeppelin', () => this.dailyFreeGift('zeppelin', report, token, context));
        await collect('sendGuildGifts', () => this.sendGuildGifts(report, token));
        await collect('collectGrandCoins', () => this.grandCoins(report, token, context));
        await collect('collectAtriumRefill', () => this.atriumRefill(report, token, context));
        await collect('collectAtriumRewards', () => this.atriumRewards(report, token));
        await collect('collectOfferGifts', () => this.offerGifts(report, token, context));
        await collect('collectMail', () => this.mail(report, token, undefined, context.letters ??= new Set()));

        // Revisit a source only when a later collector unlocked possible rewards.
        const dependent = [
            [['collectDailyOffers', 'collectShowcases', 'collectStages'], () => this.specialOffers(settings, report, token, context),
                'specialOffer_getAll'],
            ['collectQuests', () => this.questRewards(report, token,
                undefined, context.claimedQuests ??= new Set(), context.unavailableQuests ??= new Set())],
            ['collectGuildPrestige', () => this.prestige(context), 'clan_prestigeFarmAllRewards'],
            ['collectBattlePass', () => this.battlePassRewards(report, token, context)],
            ['collectPowerTournament', () => this.powerTournamentRewards(report, token, context)]
        ];
        const checked = new Map();
        let before;
        do {
            before = this.actions;
            for (const [section, action, method] of dependent) {
                if (token.stopped) return;
                const revision = () => method ? this.revision(method) : this.actions;
                if (checked.get(section) === revision()) continue;
                await this.source(section, action, report);
                checked.set(section, revision());
            }
        } while (!token.stopped && this.actions > before);
        if (!token.stopped && !this.actions) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
}
