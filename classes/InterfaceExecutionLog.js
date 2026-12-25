class InterfaceExecutionLog {
    static #unresolvedMethods = new Set([
        'subscriptionFarm', 'newYearGiftOpen', 'adventure_raid',
        'adventure_endBattle', 'adventureSolo_endBattle', 'adventure_turnCollectBuff', 'adventureSolo_turnCollectBuff',
        'titanArenaEndBattle', 'heroTalent_farmReward',
        'missionEnd'
    ]);
    static #rewardMethods = new Set([
        'titanArtifactChestOpen', 'pet_chestOpen', 'ascensionChest_open', 'titanUseSummonCircle',
        'artifactChestOpen', 'bossOpenChest', 'towerFullSkip', 'towerEndBattle', 'towerNextChest',
        'towerSkipFloor', 'towerNextFloor', 'towerOpenChest', 'zeppelinGiftFarm', 'grandFarmCoins',
        'clan_prestigeFarmAllRewards', 'expeditionFarm', 'inventoryExchangeStones', 'inventoryExchangeTitanStones', 'titanSkinUpgrade',
        'quest_farmNonClan', 'quest_questsFarm', 'mailFarm', 'consumableUseLootBox',
        'titanArenaFarmDailyReward', 'hallOfFameFarmTrophyReward', 'questFarm', 'tower_farmPointRewards', 'tower_farmSkullReward',
        'heroTitanGiftDrop', 'dailyBonusFarm', 'specialOffer_farmReward', 'battlePass_farmReward',
        'offerFarmReward', 'shopBuy', 'powerTournament_dailyFarm', 'gacha_refill', 'gacha_farmOpenings', 'gacha_open', 'saleShowcase_farmReward', 'dungeonEndBattle', 'dungeonSaveProgress', 'bossRaid', 'consumableUseHeroXp', 'epicBrawl_farmWinStreak', 'epicBrawl_endBattle', 'titanArenaEndRaid', 'titanArenaCompleteTier', 'clanRaid_endNodeBattle', 'missionRaid'
    ]);
    #storage;
    #days = new Map();
    #contexts = new Set();
    #getUser;
    #refreshUser;

    constructor(storage, { getUser, refreshUser } = {}) {
        this.#storage = storage;
        this.#getUser = getUser;
        this.#refreshUser = refreshUser;
    }

    // nextDayTs — майбутня межа доби в секундах, отримана від сервера.
    dayKey(nextDayTs, now = Date.now()) {
        const boundary = Number(nextDayTs);
        if (!Number.isSafeInteger(boundary) || boundary * 1000 <= now) return null;
        return Math.floor(boundary / 86400);
    }

    async resolveDay(user, refresh, time = Date.now()) {
        const find = info => [info?.nextDayTs, info?.nextServerDayTs]
            .map(value => Number(value))
            .find(value => this.dayKey(value, time) !== null);
        let boundary = find(user);
        if (boundary === undefined) boundary = find(await refresh());
        if (boundary === undefined) throw new Error('Game day boundary unavailable');
        return { key: this.dayKey(boundary, time), boundary };
    }

    #day(key) {
        if (!Number.isSafeInteger(key)) throw new TypeError('Invalid game day');
        if (this.#days.has(key)) return this.#days.get(key);
        const day = this.#storage.openExecutionLog(key);
        this.#days.set(key, day);
        return day;
    }

    // Форми відповідей підтверджені відповідними HAR; інші методи не вгадуються.
    static rewards(method, response) {
        let rewards;
        if (method === 'missionRaid' && response && typeof response === 'object' && !Array.isArray(response) &&
            Object.keys(response).some(key => /^\d+$/.test(key)) && Object.keys(response).every(key => /^\d+$/.test(key) || key === 'raid'))
            rewards = Object.values(response);
        else if (method === 'grandFarmCoins' && Array.isArray(response?.reward) && response.reward.length === 0 && response.grandCoin != null &&
            Number.isFinite(Number(response.grandCoin)) && Number(response.grandCoin) >= 0 && Number(response.grandCoin) < 1)
            rewards = [];
        else if (method === 'gacha_refill' && response === null)
            rewards = [];
        else if (method === 'powerTournament_dailyFarm' && response?.success === true && response.reward === null)
            rewards = [];
        else if (method === 'saleShowcase_farmReward' && response && Object.hasOwn(response, 'reward') &&
            (response.reward === null || Array.isArray(response.reward) && response.reward.length === 0)) rewards = [];
        else if (method === 'epicBrawl_endBattle' && typeof response?.result?.win === 'boolean' &&
            Object.hasOwn(response.result, 'reward') && response.result.reward === null)
            rewards = [];
        else if (method === 'epicBrawl_endBattle' && typeof response?.result?.win === 'boolean' &&
            response.result.reward && typeof response.result.reward === 'object' && !Array.isArray(response.result.reward))
            rewards = [response.result.reward];
        else if (method === 'titanArenaEndRaid' && response?.results && typeof response.results === 'object' &&
            !Array.isArray(response.results) && Object.keys(response.results).length &&
            Object.values(response.results).every(result => result?.reward && typeof result.reward === 'object' &&
                (!Array.isArray(result.reward) || result.reward.length === 0)))
            rewards = Object.values(response.results).flatMap(result => Array.isArray(result.reward) ? [] : [result.reward]);
        else if (method === 'clanRaid_endNodeBattle' && typeof response?.win === 'boolean' &&
            typeof response.points === 'number' && Number.isFinite(response.points) && response.points >= 0 && response.reward &&
            typeof response.reward === 'object' && (!Array.isArray(response.reward) || response.reward.length === 0))
            rewards = Array.isArray(response.reward) ? [] : [response.reward];
        else if (method === 'titanArenaCompleteTier' && response?.tierReward &&
            typeof response.tierReward === 'object' && !Array.isArray(response.tierReward)) rewards = [response.tierReward];
        else if (method === 'bossRaid' && response?.everyWinReward && typeof response.everyWinReward === 'object' && !Array.isArray(response.everyWinReward))
            rewards = [response.everyWinReward];
        else if (method === 'consumableUseHeroXp' && response?.heroXp && typeof response.heroXp === 'object' && !Array.isArray(response.heroXp))
            rewards = [{ heroXp: response.heroXp }];
        else if (method === 'epicBrawl_farmWinStreak' && response && typeof response === 'object' && !Array.isArray(response))
            rewards = [response];
        else if (method === 'titanArtifactChestOpen' && Array.isArray(response?.reward)) rewards = response.reward;
        else if (method === 'powerTournament_dailyFarm' && response?.success === true && response.reward &&
            typeof response.reward === 'object' && !Array.isArray(response.reward)) rewards = [response.reward];
        else if (method === 'gacha_farmOpenings' && response?.farmed && typeof response.farmed === 'object' && !Array.isArray(response.farmed))
            rewards = [response.farmed];
        else if (method === 'gacha_open' && response?.rewards && typeof response.rewards === 'object' && !Array.isArray(response.rewards) &&
            Object.values(response.rewards).every(Array.isArray)) rewards = Object.values(response.rewards).flat();
        else if (['pet_chestOpen', 'ascensionChest_open', 'titanUseSummonCircle'].includes(method) && Array.isArray(response?.rewards)) rewards = response.rewards;
        else if (method === 'artifactChestOpen' && Array.isArray(response?.chestReward) && Array.isArray(response?.levelUpReward))
            rewards = [...response.chestReward, ...response.levelUpReward];
        else if (method === 'bossOpenChest' && Array.isArray(response?.rewards?.free) && Array.isArray(response?.rewards?.payed))
            rewards = [...response.rewards.free, ...response.rewards.payed];
        else if (method === 'towerFullSkip' && response?.reward && typeof response.reward === 'object' && !Array.isArray(response.reward))
            rewards = Object.values(response.reward);
        else if (['towerEndBattle', 'towerNextChest', 'towerSkipFloor', 'towerNextFloor'].includes(method) &&
            response && typeof response === 'object' && !Array.isArray(response)) {
            rewards = [response.reward, response.skullReward].filter(value =>
                value && typeof value === 'object' && !Array.isArray(value));
        }
        else if (['dungeonEndBattle', 'dungeonSaveProgress', 'towerOpenChest', 'zeppelinGiftFarm', 'grandFarmCoins', 'clan_prestigeFarmAllRewards', 'expeditionFarm',
            'inventoryExchangeStones', 'inventoryExchangeTitanStones', 'titanSkinUpgrade'].includes(method) && response?.reward &&
            typeof response.reward === 'object' && !Array.isArray(response.reward)) rewards = [response.reward];
        else if (['quest_farmNonClan', 'quest_questsFarm'].includes(method) && Array.isArray(response)) rewards = response;
        else if (['mailFarm', 'consumableUseLootBox', 'titanArenaFarmDailyReward'].includes(method) &&
            response && typeof response === 'object' && !Array.isArray(response)) rewards = Object.values(response);
        else if (['questFarm', 'hallOfFameFarmTrophyReward', 'tower_farmPointRewards', 'tower_farmSkullReward', 'heroTitanGiftDrop',
            'dailyBonusFarm', 'specialOffer_farmReward', 'battlePass_farmReward', 'offerFarmReward', 'shopBuy', 'gacha_refill'].includes(method) &&
            response && typeof response === 'object' && !Array.isArray(response)) rewards = [response];
        else return null;

        const totals = {};
        for (const reward of rewards) {
            if (!reward || typeof reward !== 'object' || Array.isArray(reward)) return null;
            for (const [type, entries] of Object.entries(reward)) {
                if (entries && typeof entries === 'object' && !Array.isArray(entries)) {
                    for (const [id, value] of Object.entries(entries)) {
                        const amount = Number(value);
                        if (!Number.isFinite(amount) || amount < 0) return null;
                        if (amount > 0) {
                            const key = `${type}:${id}`;
                            totals[key] = (totals[key] ?? 0) + amount;
                        }
                    }
                } else {
                    // Деякі ресурси, зокрема gold, приходять без окремого ID.
                    const amount = Number(entries);
                    if (!Number.isFinite(amount) || amount < 0) return null;
                    if (amount > 0) totals[type] = (totals[type] ?? 0) + amount;
                }
            }
        }
        return totals;
    }

    // Окремий API для одного виконання скрипта не перехоплює чужі запити.
    static scopedApi(api, getRecorder) {
        return {
            async call(method, ...args) {
                const onReward = getRecorder();
                const response = await api.call(method, ...args);
                if (method === 'titanArenaFarmDailyReward' && response === undefined) return;
                try {
                    const rewards = InterfaceExecutionLog.rewards(method, response);
                    if (onReward && rewards !== null && method === 'titanArenaEndRaid')
                        await onReward({ raids: 1 });
                    if (onReward && rewards !== null && method === 'titanArenaCompleteTier')
                        await onReward({ tiers: 1 });
                    if (onReward && method === 'epicBrawl_endBattle' && rewards !== null)
                        await onReward({ [response.result.win ? 'wins' : 'losses']: 1 });
                    if (onReward && method === 'clanRaid_endNodeBattle' && rewards !== null)
                        await onReward({ points: Number(response.points), [response.win ? 'wins' : 'losses']: 1 });
                    const floor = Number(response?.dungeon?.floorNumber);
                    const hasFloor = Number.isSafeInteger(floor) && floor > 0;
                    const dungeonBattle = method === 'dungeonEndBattle' && rewards !== null &&
                        (hasFloor || response?.states && typeof response.states === 'object' && !Array.isArray(response.states));
                    if (onReward && dungeonBattle) {
                        await onReward({ ...rewards, actions: 1 });
                        if (hasFloor) await onReward(null, { method: 'dungeonFloor', response: floor });
                    } else if (onReward && rewards && Object.keys(rewards).length) await onReward(rewards);
                    if (onReward && method === 'titanArenaGetStatus' && (!response || typeof response !== 'object' || !response.status))
                        await onReward(null, { method, response });
                    if (onReward && method === 'registration' && !(typeof response?.isNewUser === 'boolean' && response?.userId != null))
                        await onReward(null, { method, response });
                    if (onReward && (method === 'dungeonEndBattle' && !dungeonBattle || InterfaceExecutionLog.#unresolvedMethods.has(method) ||
                        (InterfaceExecutionLog.#rewardMethods.has(method) && rewards === null)) &&
                        !(method === 'powerTournament_dailyFarm' && response?.success !== true))
                        await onReward(null, { method, response });
                    const battle = args[0]?.result;
                    if (onReward && method === 'towerEndBattle' && battle?.win !== false && Number(battle?.stars) > 0)
                        await onReward(1);
                } catch (error) {
                    console.error('Execution log could not record rewards:', error);
                }
                return response;
            }
        };
    }

    // [час початку, хто, блок позитивних дій, необов'язкова версія]
    begin(dayKey, who, time = Date.now(), version = null) {
        if (typeof who !== 'string' || !who) throw new TypeError('Invalid block');
        const entry = [time, who, []];
        if (version) entry.push(version);
        const day = this.#day(dayKey);
        day.push(entry);
        return day[day.length - 1];
    }

    async #block(context, time) {
        if (typeof this.#getUser !== 'function' || typeof this.#refreshUser !== 'function')
            throw new TypeError('Game day source unavailable');
        const { key } = await this.resolveDay(this.#getUser(), this.#refreshUser, time);
        if (!context.days.has(key)) context.days.set(key, this.begin(key, context.who, time, context.version));
        return context.days.get(key);
    }

    async beginBlock(who, time = Date.now(), version = null) {
        const context = { who, version, days: new Map() };
        await this.#block(context, time);
        this.#contexts.add(context);
        return context;
    }

    endBlock(context) {
        this.#contexts.delete(context);
    }

    // Один callback створюється на одне виконання скрипта.
    rewardRecorder(context, script) {
        const counted = new WeakSet();
        return async (rewards, diagnostic = null) => {
            const time = Date.now();
            let block;
            do { block = await this.#block(context, time); }
            while (![...context.days.values()].includes(block));
            if (diagnostic) this.diagnostic(block, script, diagnostic, time, !counted.has(block));
            else this.action(block, script, rewards, time, !counted.has(block));
            counted.add(block);
        };
    }

    // Додатковий шостий елемент містить нерозібрані відповіді у порядку отримання.
    diagnostic(block, ident, { method, response }, time, countExecution) {
        if (method === 'dungeonFloor') {
            const entry = block[2].find(item => item[1] === ident);
            if (!entry) throw new TypeError('Missing dungeon battle');
            if (!entry[6]) entry[6] = [response, response];
            else entry[6][1] = response;
            return;
        }
        const serialized = JSON.stringify(response);
        if (serialized === undefined) return;
        const value = JSON.parse(serialized);
        let entry = block[2].find(item => item[1] === ident);
        if (!entry) {
            entry = [time, ident, {}, 1, time, []];
            block[2].push(entry);
            entry = block[2][block[2].length - 1];
        } else {
            if (countExecution) entry[3]++;
            entry[4] = time;
            entry[5] ??= [];
        }
        entry[5].push([time, method, value]);
    }

    // ident — ім'я скрипта; result — число або об'єкт сум за ключами «тип:ID».
    // [час першої, ідент, накопичено, кількість виконань, час останньої]
    action(block, ident, result, time = Date.now(), countExecution = true) {
        if (typeof ident !== 'string' || !ident) throw new TypeError('Invalid script name');
        const resourceResult = result && typeof result === 'object' && !Array.isArray(result);
        if (resourceResult) {
            const values = Object.values(result);
            if (!values.length || values.some(value => !Number.isFinite(value) || value < 0))
                throw new TypeError('Invalid resource result');
            if (!values.some(value => value > 0)) return;
        } else if (!Number.isFinite(result) || result <= 0) return;
        let entry = block[2].find(item => item[1] === ident);
        if (!entry) {
            if (!countExecution) throw new TypeError('Missing first execution');
            block[2].push([time, ident, resourceResult ? { ...result } : result, 1, time]);
            return;
        }
        if (resourceResult) {
            if (typeof entry[2] === 'number') entry[2] = { actions: entry[2] };
            if (!entry[2] || typeof entry[2] !== 'object' || Array.isArray(entry[2]))
                throw new TypeError('Invalid accumulated result');
            for (const [id, value] of Object.entries(result)) entry[2][id] = (entry[2][id] ?? 0) + value;
        } else {
            if (typeof entry[2] === 'number') entry[2] += result;
            else if (entry[2] && typeof entry[2] === 'object' && !Array.isArray(entry[2]))
                entry[2].actions = (entry[2].actions ?? 0) + result;
            else throw new TypeError('Invalid accumulated result');
        }
        if (countExecution) entry[3]++;
        entry[4] = time;
    }

    // Розгорнута структура для подальшого форматування під час експорту.
    expand(dayKey) {
        return this.#day(dayKey).map(([time, who, actions, version]) => ({
            time,
            who,
            version,
            actions: actions.map(([first, script, accumulated, count, last, responses, floors]) => ({
                first, script, accumulated, count, last, responses, floors
            }))
        }));
    }

    text(dayKey, { labels, formatTime, formatWho, formatScript }) {
        const lines = [`${labels.day}: ${dayKey}`];
        for (const block of this.expand(dayKey)) {
            lines.push('');
            if (block.version) lines.push(`Version [${block.version}]`);
            lines.push(`${formatTime(block.time)} ${formatWho(block.who)}`);
            for (const entry of block.actions) {
                const end = entry.count > 1 ? ` .. ${formatTime(entry.last)}` : '';
                lines.push(`  ${formatScript(entry.script)}: ${formatTime(entry.first)}${end} x${entry.count}`);
                if (entry.accumulated && typeof entry.accumulated === 'object') {
                    for (const [resource, amount] of Object.entries(entry.accumulated))
                        lines.push(`       ${resource}: ${amount}`);
                } else lines.push(`       actions: ${entry.accumulated}`);
                if (entry.floors) lines.push(`       floors: ${entry.floors[0]}–${entry.floors[1]}`);
                for (const [time, method, response] of entry.responses ?? [])
                    lines.push(`       ${formatTime(time)} ${method}: ${JSON.stringify(response)}`);
            }
        }
        return lines.join('\n');
    }

    remove(dayKey) {
        this.#storage.removeExecutionLog(dayKey);
        this.#days.delete(dayKey);
        for (const context of this.#contexts) context.days.delete(dayKey);
    }

    // download має підтверджувати завершення збереження, а не лише його початок.
    async archiveOldest(download, format) {
        const [day] = this.#storage.executionLogDays();
        if (day === undefined) return false;
        const snapshot = JSON.stringify(this.#day(day));
        const content = format(day);
        if (await download(day, content) !== true) return false;
        if (JSON.stringify(this.#day(day)) !== snapshot) return false;
        this.remove(day);
        return true;
    }

    flush() {
        this.#storage.flush();
    }
}
