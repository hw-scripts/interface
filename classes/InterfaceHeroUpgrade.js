class InterfaceHeroUpgrade {
    constructor(heroes, api, assets, library, storage) {
        Object.assign(this, { heroes, api, assets, library, storage });
    }

    async refresh() {
        await this.heroes.refresh({ api: this.api, assets: this.assets });
    }

    select(depth) {
        const heroes = Object.values(this.heroes).sort((a, b) =>
            Number(b.properties.level) - Number(a.properties.level) || a.id - b.id);
        return depth ? heroes.slice(0, depth) : heroes;
    }

    selection(depth, teamLevel) {
        const order = JSON.parse(this.storage.get('heroUpgrade:order') ?? '[]');
        const controls = JSON.parse(this.storage.get('heroUpgrade:order:controls') ?? '{}');
        if (!Array.isArray(order) || !controls || typeof controls !== 'object' || Array.isArray(controls))
            throw new Error('SCRIPT_API_ERROR');
        const all = Object.values(this.heroes).sort((a, b) => Number(b.properties.power) - Number(a.properties.power));
        const ids = [...new Set([...order.map(Number), ...all.map(hero => hero.id)])];
        const heroes = ids.map(id => this.heroes[id]).filter(hero => hero && !hero.isFullyUpgraded(this.library, teamLevel));
        return { heroes: depth ? heroes.slice(0, depth) : heroes, controls };
    }

    limit(controls, id, key) {
        const value = Number(controls?.[id]?.[key] ?? 0);
        if (!Number.isSafeInteger(value) || value < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        return value || Infinity;
    }

    equipmentSlots(hero) {
        const state = hero.properties;
        const items = this.library?.hero?.[hero.id]?.color?.[state.color]?.items;
        if (!items || typeof items !== 'object') return [];
        return Object.entries(items).map(([slot, item]) => ({ slot: Number(slot), item: Number(item) }))
            .filter(({ slot, item }) => Number.isSafeInteger(slot) && Number.isSafeInteger(item) && item > 0);
    }

    async equip(hero, token, changed) {
        let inventory = await this.api.call('inventoryGet');
        let equipped = 0;
        for (const { slot, item } of this.equipmentSlots(hero)) {
            if (token.stopped) return equipped;
            const state = hero.properties;
            const requiredLevel = Number(this.library?.inventoryItem?.gear?.[item]?.heroLevel ?? 0);
            if (Object.hasOwn(state.slots ?? {}, slot) || Number(state.level) < requiredLevel ||
                Number(inventory?.gear?.[item] ?? 0) < 1) continue;
            await hero.insertItem(slot);
            changed();
            await hero.refresh();
            if (!Object.hasOwn(hero.properties.slots ?? {}, slot)) throw new Error('SCRIPT_API_ERROR');
            equipped++;
            if (token.stopped) return equipped;
            inventory = await this.api.call('inventoryGet');
        }
        return equipped;
    }

    async promote(hero, token, changed) {
        const slots = this.equipmentSlots(hero);
        const state = hero.properties;
        if (token.stopped || !slots.length || !slots.every(({ slot }) => Object.hasOwn(state.slots ?? {}, slot))) return 0;
        await hero.promote();
        changed();
        await hero.refresh();
        if (Number(hero.properties.color) !== Number(state.color) + 1) throw new Error('SCRIPT_API_ERROR');
        return 1;
    }

    async craftItem(type, itemId, amount, token, changed, allowGold, parents = new Set()) {
        if (token.stopped) return false;
        let inventory = await this.api.call('inventoryGet');
        if (Number(inventory?.[type]?.[itemId] ?? 0) >= amount) return true;
        const key = `${type}:${itemId}`;
        if (parents.has(key) || !['gear', 'scroll'].includes(type)) return false;
        const definition = this.library?.inventoryItem?.[type]?.[itemId];
        if (!definition) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const missing = amount - Number(inventory?.[type]?.[itemId] ?? 0);
        const recipe = definition.craftRecipe;
        const components = Object.entries(recipe ?? {}).flatMap(([kind, entries]) =>
            kind === 'gold' || !entries || typeof entries !== 'object' ? [] :
                Object.entries(entries).map(([id, quantity]) => ({ kind, id, quantity: Number(quantity) })));
        const fragmentCount = Number(definition.fragmentMergeCost?.fragmentCount ?? 0);
        if (!components.length && !fragmentCount) return false;
        if (components.some(({ quantity }) => !Number.isSafeInteger(quantity) || quantity <= 0) ||
            !Number.isSafeInteger(fragmentCount) || fragmentCount < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const nextParents = new Set(parents).add(key);
        for (const component of components) {
            if (token.stopped) return false;
            if (['gear', 'scroll'].includes(component.kind) &&
                !await this.craftItem(component.kind, component.id, component.quantity * missing, token, changed, allowGold, nextParents)) return false;
        }
        if (components.some(component => ['gear', 'scroll'].includes(component.kind)))
            inventory = await this.api.call('inventoryGet');
        if (token.stopped) return false;
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return false;
        const cost = Number((components.length ? recipe?.gold : definition.fragmentMergeCost?.gold) ?? 0) * missing;
        if (!Number.isSafeInteger(cost) || cost < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const gold = Number(user?.gold);
        if (!Number.isSafeInteger(gold) || gold < 0) throw new Error('SCRIPT_API_ERROR');
        if (cost > 0 && !allowGold || gold < cost) return false;
        if (components.length) {
            if (components.some(({ kind, id, quantity }) => Number(inventory?.[kind]?.[id] ?? 0) < quantity * missing)) return false;
        } else {
            const fragmentType = type === 'scroll' ? 'fragmentScroll' : 'fragmentGear';
            if (Number(inventory?.[fragmentType]?.[itemId] ?? 0) < fragmentCount * missing) return false;
        }
        await this.api.call(components.length ? 'inventoryCraftRecipe' : 'inventoryCraftFragments',
            { type, libId: Number(itemId), amount: missing });
        changed();
        inventory = await this.api.call('inventoryGet');
        if (Number(inventory?.[type]?.[itemId] ?? 0) < amount) throw new Error('SCRIPT_API_ERROR');
        return true;
    }

    farmTarget(type, itemId, amount, inventory, parents = new Set()) {
        if (Number(inventory?.[type]?.[itemId] ?? 0) >= amount) return null;
        const missing = amount - Number(inventory?.[type]?.[itemId] ?? 0);
        const key = `${type}:${itemId}`;
        if (parents.has(key)) return null;
        const definition = this.library?.inventoryItem?.[type]?.[itemId];
        if (!definition && !['gear', 'scroll'].includes(type)) return { type, itemId: Number(itemId), amount };
        if (!definition) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const nextParents = new Set(parents).add(key);
        let hasComponents = false;
        for (const [kind, entries] of Object.entries(definition.craftRecipe ?? {})) {
            if (kind === 'gold' || !entries || typeof entries !== 'object') continue;
            for (const [id, quantity] of Object.entries(entries)) {
                hasComponents = true;
                const needed = Number(quantity) * missing;
                if (!Number.isSafeInteger(needed) || needed <= 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                if (Number(inventory?.[kind]?.[id] ?? 0) < needed)
                    return this.farmTarget(kind, id, needed, inventory, nextParents);
            }
        }
        if (hasComponents) return null;
        const count = Number(definition.fragmentMergeCost?.fragmentCount ?? 0);
        if (!Number.isSafeInteger(count) || count < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        if (count && ['gear', 'scroll'].includes(type)) {
            const fragmentType = type === 'scroll' ? 'fragmentScroll' : 'fragmentGear';
            const amountNeeded = count * missing;
            if (Number(inventory?.[fragmentType]?.[itemId] ?? 0) >= amountNeeded) return null;
            return { type: fragmentType, itemId: Number(itemId), amount: amountNeeded };
        }
        return { type, itemId: Number(itemId), amount };
    }

    gearShopNeeds(heroes, inventory) {
        const available = structuredClone(inventory ?? {});
        const needs = new Map();
        const add = (type, id, amount, parents = new Set()) => {
            const key = `${type}:${id}`;
            if (parents.has(key) || amount <= 0) return;
            const owned = Number(available?.[type]?.[id] ?? 0);
            const missing = Math.max(0, amount - owned);
            if (available[type]) available[type][id] = Math.max(0, owned - amount);
            if (!missing) return;
            needs.set(key, (needs.get(key) ?? 0) + missing);
            if (!['gear', 'scroll'].includes(type)) return;
            const definition = this.library?.inventoryItem?.[type]?.[id];
            if (!definition) throw new Error('SCRIPT_LIBRARY_NOT_READY');
            const next = new Set(parents).add(key);
            const components = Object.entries(definition.craftRecipe ?? {}).flatMap(([kind, entries]) =>
                kind === 'gold' || !entries || typeof entries !== 'object' ? [] :
                    Object.entries(entries).map(([item, quantity]) => ({ kind, item, quantity: Number(quantity) })));
            for (const component of components) {
                if (!Number.isSafeInteger(component.quantity) || component.quantity <= 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                add(component.kind, component.item, component.quantity * missing, next);
            }
            if (!components.length) {
                const count = Number(definition.fragmentMergeCost?.fragmentCount ?? 0);
                if (!Number.isSafeInteger(count) || count < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                if (count) add(type === 'gear' ? 'fragmentGear' : 'fragmentScroll', id, count * missing, next);
            }
        };
        for (const hero of heroes) for (const { slot, item } of this.equipmentSlots(hero)) {
            const definition = this.library?.inventoryItem?.gear?.[item];
            if (!definition) throw new Error('SCRIPT_LIBRARY_NOT_READY');
            if (!Object.hasOwn(hero.properties.slots ?? {}, slot) && Number(hero.properties.level) >= Number(definition.heroLevel ?? 0))
                add('gear', item, 1);
        }
        return needs;
    }

    async buyNeededGear(heroes, allowGold, token, changed) {
        const skipped = new Set();
        while (!token.stopped) {
            const inventory = await this.api.call('inventoryGet');
            const user = await this.api.call('userGetInfo');
            const shops = await this.api.call('shopGetAll');
            if (token.stopped) return;
            const needs = this.gearShopNeeds(heroes, inventory);
            let purchase = null;
            for (const shopId of [1, 4, 5, 6, 8, 9, 10, 17]) {
                for (const slot of Object.values(shops?.[shopId]?.slots ?? {})) {
                    const key = `${shopId}:${slot.id}`;
                    if (skipped.has(key) || slot.bought || slot.purchaseDisabled ||
                        slot.amountAvailable != null && Number(slot.amountAvailable) === 0) continue;
                    const rewards = Object.entries(slot.reward ?? {});
                    if (rewards.length !== 1 || !['gear', 'scroll', 'fragmentGear', 'fragmentScroll'].includes(rewards[0][0])) continue;
                    const [type, items] = rewards[0];
                    if (!items || typeof items !== 'object' || Object.keys(items).length !== 1) continue;
                    const [id, quantity] = Object.entries(items)[0];
                    if (!(Number(quantity) > 0) || !(needs.get(`${type}:${id}`) > 0)) continue;
                    const costs = Object.entries(slot.cost ?? {});
                    if (!costs.length || !costs.every(([currency, cost]) => {
                        if (currency === 'gold') return allowGold && Number(cost) > 0 && Number(user?.gold) >= Number(cost);
                        if (currency !== 'coin' || !cost || typeof cost !== 'object' || !Object.keys(cost).length) return false;
                        return Object.entries(cost).every(([coin, value]) => Number(value) > 0 && Number(inventory?.coin?.[coin]) >= Number(value));
                    })) continue;
                    purchase = { shopId, slot, key, type, id };
                    break;
                }
                if (purchase) break;
            }
            if (!purchase) return;
            await this.api.call('shopBuy', { shopId: purchase.shopId, slot: purchase.slot.id,
                cost: purchase.slot.cost, reward: purchase.slot.reward });
            changed();
            if (token.stopped) return;
            const updated = await this.api.call('inventoryGet');
            if (Number(updated?.[purchase.type]?.[purchase.id] ?? 0) <= Number(inventory?.[purchase.type]?.[purchase.id] ?? 0))
                skipped.add(purchase.key);
        }
    }

    missionOptions(target, missions) {
        const options = [];
        for (const mission of Object.values(missions ?? {})) {
            const id = Number(mission.id);
            if (!Number.isSafeInteger(id) || Number(mission.stars) !== 3) continue;
            const definition = this.library?.mission?.[id];
            const mode = definition?.normalMode;
            const cost = Number(mode?.cost?.stamina ?? 0) + Number(mode?.tryCost?.stamina ?? 0);
            if (!(cost > 0)) continue;
            let expectedYield = 0;
            for (const wave of Object.values(mode?.waves ?? {}))
                for (const enemy of Object.values(wave?.enemies ?? {}))
                    for (const drop of Object.values(enemy?.drop ?? {})) {
                        const amount = Number(drop?.reward?.[target.type]?.[target.itemId] ?? 0);
                        const chance = Number(drop?.chance ?? 0);
                        expectedYield += amount * (chance > 1 ? chance / 100 : chance);
                    }
            const isHeroic = Number(definition?.isHeroic) === 1;
            const attempts = isHeroic ? Math.max(0, 3 - Number(mission.triesSpent ?? 0)) : Infinity;
            if (expectedYield > 0 && attempts > 0) options.push({ id, cost, expectedYield, attempts, isHeroic });
        }
        return options.sort((a, b) => Number(b.isHeroic) - Number(a.isHeroic) || b.id - a.id);
    }

    async farmGear(target, campaign, allowEnergy, report, token, changed, heroId) {
        if (!allowEnergy || token.stopped) return 0;
        const missions = await this.api.call('missionGetAll');
        if (token.stopped) return 0;
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return 0;
        const vipPoints = Number(user?.vipPoints);
        const stamina = Number(user?.refillable?.find(item => Number(item.id) === 1)?.amount);
        if (!Number.isFinite(vipPoints) || vipPoints < 0 || !Number.isFinite(stamina) || stamina < 0)
            throw new Error('SCRIPT_API_ERROR');
        const vipLevels = this.library?.level?.vip;
        if (!vipLevels) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const vipLevel = Math.max(0, ...Object.values(vipLevels)
            .filter(level => Number(level.vipPoints) <= vipPoints).map(level => Number(level.level) || 0));
        if (!vipLevel) return 0;
        const mission = this.missionOptions(target, missions)[0];
        if (!mission) return 0;
        const times = mission.isHeroic ? 1 : 10;
        if (stamina < mission.cost * times) return 0;
        const translate = (key, fallback) => {
            try {
                const value = this.translate?.(key);
                return value && value !== key ? value : fallback;
            } catch { return fallback; }
        };
        const itemType = target.type === 'fragmentGear' ? 'gear' : target.type === 'fragmentScroll' ? 'scroll' : target.type;
        const heroName = translate(`LIB_HERO_NAME_${heroId}`, `#${heroId}`);
        const itemName = itemType === 'fragmentHero' ? translate(`LIB_HERO_NAME_${target.itemId}`, `#${target.itemId}`) :
            translate(`LIB_${itemType.toUpperCase()}_NAME_${target.itemId}`, `${itemType} #${target.itemId}`);
        const missionName = translate(`LIB_MISSION_NAME_${mission.id}`, `#${mission.id}`);
        const progress = `${heroName}: ${itemName} → ${missionName}`;
        report(target.type === 'fragmentHero' ? 'SCRIPT_OPTION_FARMSOULS' : 'GEAR_FARM', progress);
        let raided = false;
        await campaign.campaign({ missions: `${mission.id}:${times}`, raidCampaign: true },
            (key, value, options) => {
                if (key === 'SCRIPT_CAMPAIGN_DONE') {
                    const completed = String(value).split(':').at(-1).trim();
                    report('SCRIPT_GEAR_RAIDS', `${progress}: ${completed}`, options);
                } else report(key, `${progress}: ${value}`, options);
            }, token, () => {
                raided = true;
                changed();
            });
        return raided && !token.stopped ? 1 : 0;
    }

    async equipment(hero, targetColor, campaign, allowGold, allowEnergy, report, token, changed, autoEquip = true) {
        if (!Number.isSafeInteger(targetColor) || targetColor < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        let done = 0;
        while (!token.stopped && Number(hero.properties.color) < targetColor) {
            const equipped = autoEquip ? await this.equip(hero, token, changed) : 0;
            done += equipped;
            if (token.stopped) break;
            const promoted = autoEquip ? await this.promote(hero, token, changed) : 0;
            done += promoted;
            if (promoted) continue;
            const state = hero.properties;
            const inventory = await this.api.call('inventoryGet');
            if (token.stopped) break;
            let progressed = false;
            for (const { slot, item } of this.equipmentSlots(hero)) {
                if (token.stopped) break;
                const definition = this.library?.inventoryItem?.gear?.[item];
                if (!definition) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                if (Object.hasOwn(state.slots ?? {}, slot) || Number(state.level) < Number(definition.heroLevel ?? 0)) continue;
                if (!autoEquip && Number(inventory?.gear?.[item] ?? 0) > 0) continue;
                if (await this.craftItem('gear', item, 1, token, changed, allowGold)) {
                    progressed = true;
                    break;
                }
                if (token.stopped) break;
                const current = await this.api.call('inventoryGet');
                const target = this.farmTarget('gear', item, 1, current);
                if (target && await this.farmGear(target, campaign, allowEnergy, report, token, changed, hero.id)) {
                    progressed = true;
                    break;
                }
            }
            if (!progressed) break;
        }
        return done;
    }

    async experience(settings, report, token, changed, Experience, selection = null) {
        return new Experience(this.api, this.storage).run(settings, report, token, changed, selection);
    }

    async experienceSelected(heroes, controls, leader, allowGold, Experience, report, token, changed) {
        const user = await this.api.call('userGetInfo');
        const teamLevel = Number(user?.level);
        if (!Number.isSafeInteger(teamLevel) || teamLevel < 1) throw new Error('SCRIPT_API_ERROR');
        let done = 0;
        while (!token.stopped) {
            const candidates = heroes.filter(hero => {
                const target = this.limit(controls, hero.id, 'levelLimit');
                return Number(hero.properties.level) < Math.min(target, teamLevel);
            });
            if (!leader) candidates.sort((a, b) => Number(a.properties.level) - Number(b.properties.level));
            const hero = candidates[0];
            if (!hero) break;
            const target = Number(hero.properties.level) + 1;
            let used = false;
            await this.experience({ reservePotions: 0 }, report, token, () => { used = true; changed(); }, Experience,
                { ids: [hero.id], controls: { [hero.id]: { levelLimit: target } } });
            if (token.stopped) break;
            if (!used) {
                if (!allowGold) break;
                const inventory = await this.api.call('inventoryGet');
                if (token.stopped) break;
                if ([9, 10, 11, 12].some(id => Number(inventory?.consumable?.[id] ?? 0) > 0)) break;
                const shops = await this.api.call('shopGetAll');
                if (token.stopped) break;
                const slot = shops?.[1]?.slots?.[2];
                if (!slot || slot.bought || slot.purchaseDisabled || !slot.cost?.gold ||
                    Object.keys(slot.cost).length !== 1 || ![9, 10, 11, 12].some(id => slot.reward?.consumable?.[id])) break;
                const freshUser = await this.api.call('userGetInfo');
                const price = Number(slot.cost.gold), gold = Number(freshUser?.gold);
                if (!Number.isSafeInteger(price) || price <= 0 || !Number.isSafeInteger(gold) || gold < 0)
                    throw new Error('SCRIPT_API_ERROR');
                if (gold < price || token.stopped) break;
                await this.api.call('shopBuy', { shopId: 1, slot: slot.id, cost: slot.cost, reward: slot.reward });
                changed();
                report('SCRIPT_SHOP_BOUGHT', 1);
                continue;
            }
            await hero.refresh();
            done++;
        }
        return done;
    }

    async buySoulStones(mode, report, token, changed) {
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return;
        await this.refresh();
        if (token.stopped) return;
        const stars = this.library?.enum?.evolutionStar;
        if (!stars) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const starNumbers = Object.keys(stars).map(Number).filter(Number.isSafeInteger).sort((a, b) => a - b);
        const maximum = Number(stars[starNumbers.at(-1)]?.summonFragmentCost);
        if (!Number.isSafeInteger(maximum) || maximum < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const fragments = { ...inventory?.fragmentHero };
        const shops = await this.api.call('shopGetAll');
        if (token.stopped) return;
        const coins = { ...inventory?.coin };
        let count = 0;
        for (const shopId of [4, 5, 6, 8, 9, 10, 17]) {
            for (const slot of Object.values(shops?.[shopId]?.slots ?? {})) {
                if (token.stopped) return;
                if (!slot || slot.bought || slot.purchaseDisabled || !slot.reward?.fragmentHero) continue;
                const rewards = Object.entries(slot.reward.fragmentHero);
                if (!rewards.length || !rewards.every(([id, quantity]) => {
                    const hero = this.heroes[id];
                    const star = hero ? Number(hero.properties.star) : 0;
                    if (hero && (!Number.isSafeInteger(star) || star < 1)) throw new Error('SCRIPT_API_ERROR');
                    const complete = star === starNumbers.at(-1);
                    if (mode === 'max' && !complete || mode === 'evolution' && complete) return false;
                    const needed = hero ? starNumbers.filter(next => next > star)
                        .reduce((sum, next) => sum + Number(stars[next].evolveFragmentCost), 0) : maximum;
                    if (!Number.isSafeInteger(needed) || needed < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                    return Number(quantity) > 0 && (complete || Number(fragments[id] ?? 0) < needed);
                })) continue;
                const costs = slot.cost;
                if (!costs || Object.keys(costs).length !== 1 || !costs.coin || typeof costs.coin !== 'object') continue;
                const entries = Object.entries(costs.coin);
                if (!entries.length || entries.some(([id, value]) => ['101', '102', '103'].includes(id) ||
                    !(Number(value) > 0) || !(Number(coins[id]) >= Number(value)))) continue;
                await this.api.call('shopBuy', { shopId, slot: slot.id, cost: slot.cost, reward: slot.reward });
                changed();
                for (const [id, value] of entries) coins[id] = Number(coins[id]) - Number(value);
                for (const [id, quantity] of rewards) fragments[id] = Number(fragments[id] ?? 0) + Number(quantity);
                report('SCRIPT_SHOP_BOUGHT', ++count);
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async farmSoulStones(heroes, mode, report, token, changed) {
        const stars = this.library?.enum?.evolutionStar;
        if (!stars) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const targets = new Map();
        for (const hero of heroes) {
            const star = Number(hero.properties.star);
            if (!Number.isSafeInteger(star) || star < 1) throw new Error('SCRIPT_API_ERROR');
            let needed = 0;
            for (let next = star + 1; stars[next]; next++) {
                const cost = Number(stars[next].evolveFragmentCost);
                if (!Number.isSafeInteger(cost) || cost < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                needed += cost;
            }
            targets.set(Number(hero.id), { needed, complete: !stars[star + 1] });
        }
        const starNumbers = Object.keys(stars).map(Number).filter(Number.isSafeInteger).sort((a, b) => a - b);
        const maxStar = starNumbers.at(-1);
        const maxSouls = Number(stars[maxStar]?.summonFragmentCost);
        if (!Number.isSafeInteger(maxSouls) || maxSouls < 0 || starNumbers.some(star => {
            const summoned = Number(stars[star]?.summonFragmentCost);
            const remaining = starNumbers.filter(next => next > star)
                .reduce((sum, next) => sum + Number(stars[next]?.evolveFragmentCost), 0);
            return !Number.isSafeInteger(summoned) || summoned + remaining !== maxSouls;
        })) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const owned = new Set(heroes.map(hero => Number(hero.id)));
        const missions = await this.api.call('missionGetAll');
        if (token.stopped) return 0;
        const missing = new Set();
        for (const mission of Object.values(missions ?? {})) {
            if (Number(mission.stars) !== 3) continue;
            const mode = this.library?.mission?.[mission.id]?.normalMode;
            for (const wave of Object.values(mode?.waves ?? {}))
                for (const enemy of Object.values(wave?.enemies ?? {}))
                    for (const drop of Object.values(enemy?.drop ?? {}))
                        for (const id of Object.keys(drop?.reward?.fragmentHero ?? {}))
                            if (!owned.has(Number(id)) && this.library?.hero?.[id]?.type === 'hero') missing.add(Number(id));
        }
        for (const id of missing) targets.set(id, { needed: maxSouls, complete: false });
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return 0;
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return 0;
        let stamina = Number(user?.refillable?.find(item => Number(item.id) === 1)?.amount);
        if (!Number.isFinite(stamina) || stamina < 0) throw new Error('SCRIPT_API_ERROR');
        const fragments = { ...inventory?.fragmentHero };
        let done = 0;
        const ordered = Object.values(missions ?? {}).sort((a, b) => Number(b.id) - Number(a.id));
        for (const mission of ordered) {
            if (token.stopped) return done;
            if (Number(mission.stars) !== 3) continue;
            const definition = this.library?.mission?.[mission.id], data = definition?.normalMode;
            if (Number(definition?.isHeroic) !== 1) continue;
            const soulIds = new Set();
            for (const wave of Object.values(data?.waves ?? {}))
                for (const enemy of Object.values(wave?.enemies ?? {}))
                    for (const drop of Object.values(enemy?.drop ?? {}))
                        for (const id of Object.keys(drop?.reward?.fragmentHero ?? {})) soulIds.add(Number(id));
            if (![...soulIds].some(id => {
                const target = targets.get(id);
                if (!target || mode === 'max' && !target.complete || mode === 'evolution' && target.complete) return false;
                return target.complete || Number(fragments[id] ?? 0) < target.needed;
            })) continue;
            const cost = Number(data?.cost?.stamina ?? 0) + Number(data?.tryCost?.stamina ?? 0);
            if (!(cost > 0)) continue;
            const attempts = Math.max(0, 3 - Number(mission.triesSpent ?? 0));
            const times = Math.min(attempts, Math.floor(stamina / cost));
            if (!times) continue;
            report('SCRIPT_OPTION_FARMSOULS', mission.id);
            const result = await this.api.call('missionRaid', { id: Number(mission.id), times });
            changed();
            stamina -= cost * times;
            for (const reward of Object.values(result ?? {})) {
                if (!reward || typeof reward !== 'object' || Array.isArray(reward)) throw new Error('SCRIPT_API_ERROR');
                for (const [id, count] of Object.entries(reward.fragmentHero ?? {}))
                    fragments[id] = Number(fragments[id] ?? 0) + Number(count);
            }
            done++;
        }
        return done;
    }

    async evolve(heroes, token, changed, allowGold) {
        const stars = this.library?.enum?.evolutionStar;
        if (!stars) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let done = 0;
        for (const hero of heroes) {
            while (!token.stopped) {
                const star = Number(hero.properties.star);
                if (!Number.isSafeInteger(star) || star < 1) throw new Error('SCRIPT_API_ERROR');
                const next = stars[star + 1];
                if (!next) break;
                const fragments = Number(next.evolveFragmentCost), gold = Number(next.evolveCost?.gold);
                if (!Number.isSafeInteger(fragments) || fragments < 0 || !Number.isSafeInteger(gold) || gold < 0)
                    throw new Error('SCRIPT_LIBRARY_NOT_READY');
                const inventory = await this.api.call('inventoryGet');
                const user = await this.api.call('userGetInfo');
                if (token.stopped) return done;
                const available = Number(inventory?.fragmentHero?.[hero.id] ?? 0);
                const availableGold = Number(user?.gold);
                if (!Number.isSafeInteger(available) || available < 0 || !Number.isFinite(availableGold) || availableGold < 0)
                    throw new Error('SCRIPT_API_ERROR');
                if (available < fragments || availableGold < gold || gold > 0 && !allowGold) break;
                await hero.evolve();
                changed();
                await hero.refresh();
                if (Number(hero.properties.star) !== star + 1) throw new Error('SCRIPT_API_ERROR');
                done++;
            }
        }
        return done;
    }

    async evolveArtifact(hero, slot, allowPurchase, token, changed) {
        const id = this.library?.hero?.[hero.id]?.artifacts?.[slot];
        const artifact = this.library?.artifact?.id?.[id];
        const type = this.library?.artifact?.type?.[artifact?.type];
        if (!artifact || !type) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let done = 0;
        while (!token.stopped) {
            const state = hero.properties;
            const star = Number(state.artifacts?.[slot]?.star);
            if (!Number.isSafeInteger(star) || star < 0) throw new Error('SCRIPT_API_ERROR');
            const evolution = type.evolution?.[star + 1];
            if (!evolution || Number(state.level) < Number(type.minHeroLevel)) break;
            const needed = Number(evolution.costFragmentsAmount);
            if (!Number.isSafeInteger(needed) || needed < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
            let inventory = await this.api.call('inventoryGet');
            if (token.stopped) return done;
            const available = Number(inventory?.fragmentArtifact?.[id] ?? 0);
            if (!Number.isSafeInteger(available) || available < 0) throw new Error('SCRIPT_API_ERROR');
            const enoughBase = Object.entries(evolution.costBase ?? {}).every(([kind, entries]) =>
                entries && typeof entries === 'object' && Object.entries(entries).every(([key, amount]) =>
                    Number.isSafeInteger(Number(amount)) && Number(amount) >= 0 && Number(inventory?.[kind]?.[key] ?? 0) >= Number(amount)));
            if (!enoughBase) break;
            const missing = Math.max(0, needed - available);
            if (missing) {
                if (!allowPurchase) break;
                const price = artifact.fragmentBuyCost;
                if (!price || Object.keys(price).length !== 1 || !price.coin ||
                    !Object.entries(price.coin).length || Object.entries(price.coin).some(([currency, amount]) =>
                        ['101', '102', '103'].includes(currency) || !Number.isSafeInteger(Number(amount)) ||
                        Number(amount) <= 0 || Number(inventory?.coin?.[currency] ?? 0) < Number(amount) * missing)) break;
                let result;
                try {
                    result = await this.api.call('artifactFragmentBuy', { artifactId: Number(id), amount: missing });
                } catch (error) {
                    if (error?.rpcErrorName === 'NotAvailable' &&
                        error.message?.startsWith(`Artifact #${Number(id)} purchase locked until `)) break;
                    throw error;
                }
                changed();
                if (Number(result?.fragmentArtifact?.[id]) !== missing) throw new Error('SCRIPT_API_ERROR');
                if (token.stopped) return done;
                inventory = await this.api.call('inventoryGet');
                if (Number(inventory?.fragmentArtifact?.[id] ?? 0) < needed) throw new Error('SCRIPT_API_ERROR');
            }
            if (token.stopped) return done;
            await hero.evolveArtifact(Number(slot));
            changed();
            await hero.refresh();
            if (Number(hero.properties.artifacts?.[slot]?.star) !== star + 1) throw new Error('SCRIPT_API_ERROR');
            done++;
        }
        return done;
    }

    async glyphs(heroes, allowGold, token, changed) {
        const levels = this.library?.rune?.level;
        const tiers = this.library?.rune?.tier;
        const consumables = this.library?.inventoryItem?.consumable;
        if (!Array.isArray(levels) || !Array.isArray(tiers) || !consumables) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const items = Object.values(consumables)
            .filter(item => item?.rewardType === 'enchantValue' && Number(item.rewardAmount) > 0)
            .sort((a, b) => Number(a.id) - Number(b.id));
        let done = 0;
        for (const tier of tiers) {
            for (const hero of heroes) {
                while (!token.stopped) {
                    const state = hero.properties;
                    const current = Number(state.runes?.[tier.id]);
                    if (Number(state.color) < Number(tier.color)) break;
                    if (!Number.isSafeInteger(current) || current < 0) throw new Error('SCRIPT_API_ERROR');
                    const allowed = levels.filter(level => Number(level.heroLevel) <= Number(state.level));
                    const maximum = Number(allowed.at(-1)?.enchantValue);
                    if (!Number.isSafeInteger(maximum) || maximum < 0) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                    if (current >= maximum) break;
                    if (!allowGold) return done;
                    const inventory = await this.api.call('inventoryGet');
                    if (token.stopped) return done;
                    const user = await this.api.call('userGetInfo');
                    if (token.stopped) return done;
                    const gold = Number(user?.gold);
                    if (!Number.isSafeInteger(gold) || gold < 0) throw new Error('SCRIPT_API_ERROR');
                    let choice;
                    for (const item of items) {
                        const gain = Number(item.rewardAmount);
                        if (Number(inventory?.consumable?.[item.id] ?? 0) < 1 || gain > maximum - current) continue;
                        let position = current, cost = 0;
                        while (position < current + gain) {
                            const index = levels.findLastIndex(level => Number(level.enchantValue) <= position);
                            const band = levels[index], next = levels[index + 1];
                            if (!band || !next) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                            const end = Math.min(current + gain, Number(next.enchantValue));
                            const price = Number(band.goldPerEnchantPoint);
                            if (!Number.isSafeInteger(price) || price < 0 || end <= position) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                            cost += (end - position) * price;
                            position = end;
                        }
                        if (cost <= gold) { choice = item; break; }
                    }
                    if (!choice) return done;
                    const result = await hero.enchantRune(Number(tier.id), { consumable: { [choice.id]: 1 } });
                    changed();
                    if (Number(result) !== Number(choice.rewardAmount)) throw new Error('SCRIPT_API_ERROR');
                    await hero.refresh();
                    if (Number(hero.properties.runes?.[tier.id]) !== current + Number(choice.rewardAmount))
                        throw new Error('SCRIPT_API_ERROR');
                    done++;
                }
                if (token.stopped) return done;
            }
        }
        return done;
    }

    async ascensionNode(hero, rank, nodeIndex, allowGold, token, changed) {
        if (token.stopped) return 0;
        const data = this.library?.heroAscension?.id?.[hero.id];
        const rankData = data?.nodes?.find(entry => Number(entry.rank) === rank);
        const graph = data?.graphData?.find(entry => Number(entry.rank) === rank);
        const nodeId = rankData?.nodes?.[nodeIndex];
        const node = this.library?.heroAscension?.node?.[nodeId];
        const parent = graph?.nodeParents?.[nodeIndex];
        if (!rankData || !graph || !node || !Number.isInteger(parent)) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        if (node.isEmptySkillNode || node.unlockRequirement || !node.cost) return 0;
        const state = hero.properties;
        const unlocked = state.ascensions?.[rank] ?? [];
        if (!Array.isArray(unlocked)) throw new Error('SCRIPT_API_ERROR');
        if (Number(state.color) < Number(rankData.minHeroColor) || unlocked.includes(nodeIndex) ||
            parent >= 0 && !unlocked.includes(parent)) return 0;
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return 0;
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return 0;
        const cost = node.cost;
        if (!cost || typeof cost !== 'object' || Array.isArray(cost)) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        for (const [kind, value] of Object.entries(cost)) {
            if (kind === 'gold') {
                const amount = Number(value), available = Number(user?.gold);
                if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(available) || available < 0)
                    throw new Error('SCRIPT_API_ERROR');
                if (amount > 0 && !allowGold || available < amount) return 0;
            } else {
                if (!value || typeof value !== 'object' || Array.isArray(value)) return 0;
                for (const [id, quantity] of Object.entries(value)) {
                    const amount = Number(quantity), available = Number(inventory?.[kind]?.[id] ?? 0);
                    if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(available) || available < 0)
                        throw new Error('SCRIPT_API_ERROR');
                    if (available < amount) return 0;
                }
            }
        }
        await hero.unlockAscension(nodeIndex, rank);
        changed();
        await hero.refresh();
        if (!hero.properties.ascensions?.[rank]?.includes(nodeIndex)) throw new Error('SCRIPT_API_ERROR');
        return 1;
    }

    async ascensions(heroes, allowGold, token, changed) {
        let done = 0;
        for (const hero of heroes) {
            const ranks = this.library?.heroAscension?.id?.[hero.id]?.nodes;
            if (ranks == null) continue;
            if (!Array.isArray(ranks)) throw new Error('SCRIPT_LIBRARY_NOT_READY');
            let progressed;
            do {
                progressed = false;
                for (const rank of ranks) {
                    if (!Array.isArray(rank.nodes)) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                    for (let index = 0; index < rank.nodes.length; index++) {
                        if (token.stopped) return done;
                        const opened = await this.ascensionNode(hero, Number(rank.rank), index, allowGold, token, changed);
                        done += opened;
                        if (opened) progressed = true;
                    }
                }
            } while (progressed && !token.stopped);
        }
        return done;
    }

    async roleAscensions(heroes, allowGold, token, changed) {
        const definitions = this.library?.roleAscension;
        if (!definitions) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const roles = [];
        for (const hero of heroes) {
            const perks = this.library?.hero?.[hero.id]?.perk;
            if (!Array.isArray(perks)) throw new Error('SCRIPT_LIBRARY_NOT_READY');
            for (const perk of perks) {
                const role = Object.values(definitions).find(item => Number(item.hero_perk) === Number(perk));
                if (role && !roles.some(item => Number(item.id) === Number(role.id))) roles.push(role);
            }
        }
        let done = 0;
        let states = await this.api.call('roleAscension_getAll');
        if (!states || typeof states !== 'object') throw new Error('SCRIPT_API_ERROR');
        for (const role of roles) {
            while (!token.stopped) {
                const level = Number(states?.[role.id]?.level ?? 0);
                if (!Number.isSafeInteger(level) || level < 0 || !Array.isArray(role.levels)) throw new Error('SCRIPT_API_ERROR');
                const next = role.levels.find(item => Number(item.level) === level + 1);
                if (!next) break;
                const inventory = await this.api.call('inventoryGet');
                if (token.stopped) return done;
                const cost = next.cost;
                if (!cost || typeof cost !== 'object' || Array.isArray(cost)) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                let affordable = true;
                for (const [kind, entries] of Object.entries(cost)) {
                    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) { affordable = false; break; }
                    for (const [id, quantity] of Object.entries(entries)) {
                        const amount = Number(quantity), available = Number(inventory?.[kind]?.[id] ?? 0);
                        if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(available) || available < 0)
                            throw new Error('SCRIPT_API_ERROR');
                        if (available < amount) affordable = false;
                    }
                }
                if (!affordable) break;
                await this.api.call('roleAscension_evolve', { id: Number(role.id) });
                changed();
                states = await this.api.call('roleAscension_getAll');
                if (Number(states?.[role.id]?.level) !== level + 1) throw new Error('SCRIPT_API_ERROR');
                done++;
            }
        }
        return done;
    }

    async openArtifactChests(settings, report, token, changed) {
        const limit = Number(settings.limit ?? 0);
        if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return;
        const available = Number(inventory?.consumable?.[45] ?? 0);
        if (!Number.isSafeInteger(available) || available < 0) throw new Error('SCRIPT_API_ERROR');
        let remaining = limit ? Math.min(available, limit) : available;
        if (!remaining) return 'SCRIPT_NOTHING_TO_COLLECT';
        let opened = 0;
        while (remaining > 0 && !token.stopped) {
            const amount = remaining >= 100 ? 100 : remaining > 10 ? 10 : 1;
            try {
                await this.api.call('artifactChestOpen', { free: true, amount });
                changed();
            } catch (error) {
                if (/(^|[:\\])NotEnough$/.test(String(error?.rpcErrorName ?? ''))) {
                    if (!opened) return 'SCRIPT_NOTHING_TO_COLLECT';
                    break;
                }
                throw error;
            }
            remaining -= amount;
            opened += amount;
            report('SCRIPT_RESOURCE_OPENED', opened);
        }
    }

    async openAscensionChests(settings, report, token, changed) {
        const limit = Number(settings.limit ?? 0);
        if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return;
        const available = Number(Object.values(user?.refillable ?? {}).find(item => Number(item?.id) === 47)?.amount ?? 0);
        if (!Number.isSafeInteger(available) || available < 0) throw new Error('SCRIPT_API_ERROR');
        let remaining = limit ? Math.min(available, limit) : available;
        if (!remaining) return 'SCRIPT_NOTHING_TO_COLLECT';
        let opened = 0;
        while (remaining && !token.stopped) {
            const amount = remaining >= 100 ? 100 : remaining > 10 ? 10 : 1;
            await this.api.call('ascensionChest_open', { paid: false, amount });
            changed();
            remaining -= amount;
            opened += amount;
            report('SCRIPT_RESOURCE_OPENED', opened);
        }
    }

    async exchangeSoulStones(report, token, changed) {
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return;
        const stones = inventory?.fragmentHero ?? {};
        if (!Object.values(stones).some(count => Number(count) > 0)) return 'SCRIPT_NOTHING_TO_COLLECT';
        await this.refresh();
        if (token.stopped) return;
        if (!Object.entries(stones).some(([id, count]) => Number(count) > 0 && Number(this.heroes[id]?.properties.star) === 6))
            return 'SCRIPT_NOTHING_TO_COLLECT';
        const result = await this.api.call('inventoryExchangeStones');
        const coins = Number(result?.reward?.coin?.[5]);
        if (!Number.isFinite(coins) || coins <= 0) throw new Error('SCRIPT_SOUL_EXCHANGE_INVALID');
        changed();
        report('SCRIPT_SOUL_EXCHANGE_COINS', coins);
    }

    async skills(settings, report, token, changed, getUnitData, syncSkillPoints, skillPrice, selection = null) {
        if (selection && !selection.allowGold) return 'SCRIPT_NOTHING_TO_COLLECT';
        const skillLibrary = this.library?.skill;
        if (!skillLibrary) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let controls;
        try { controls = JSON.parse(this.storage.get('heroSkills:order:controls') || '{}'); }
        catch { controls = {}; }
        if (selection) controls = selection.controls ?? {};
        const expected = new Map();
        let done = 0;
        let heroes = await getUnitData('hero');
        if (token.stopped) return;
        let savedOrder;
        try { savedOrder = JSON.parse(this.storage.get('heroSkills:order') || '[]'); } catch { savedOrder = []; }
        const ids = selection ? selection.ids.map(Number) : [...new Set([...(Array.isArray(savedOrder) ? savedOrder.map(Number) : []),
            ...Object.values(heroes).sort((a, b) => Number(b.power || 0) - Number(a.power || 0)).map(hero => Number(hero.id))])];
        let user = await this.api.call('userGetInfo');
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
                    const price = skillPrice(level);
                    if (Number.isFinite(price) && gold >= price) { choice = { heroId, tier, skillId: id, level }; break; }
                }
                if (choice) break;
            }
            if (!choice || token.stopped) break;
            await this.api.call('heroUpgradeSkill', { heroId: choice.heroId, skill: choice.tier });
            changed();
            expected.set(`${choice.heroId}:${choice.skillId}`, choice);
            done++;
            if (token.stopped) break;
            user = await this.api.call('userGetInfo', {}, {}, { allowEstimate: true });
            if (token.stopped) break;
            heroes = await this.api.call('heroGetAll', {}, {}, { allowEstimate: true });
            if (Number(heroes?.[choice.heroId]?.skills?.[choice.skillId]) !== choice.level + 1)
                throw new Error('SCRIPT_SKILLS_NOT_CONFIRMED');
        }
        if (token.stopped) return;
        if (!done) return 'SCRIPT_NOTHING_TO_COLLECT';
        // Only a server snapshot can confirm the estimated levels and derived power.
        user = await this.api.call('userGetInfo');
        syncSkillPoints(user?.refillable?.find(item => Number(item.id) === 2));
        if (token.stopped) return;
        const confirmed = await getUnitData('hero');
        for (const { heroId, skillId, level } of expected.values()) {
            if (Number(confirmed?.[heroId]?.skills?.[skillId]) !== level + 1)
                throw new Error('SCRIPT_SKILLS_NOT_CONFIRMED');
            this.heroes[heroId]?.update(confirmed[heroId]);
        }
        report('SCRIPT_SKILLS_UPGRADED', done);
    }

    async titanGift(report, token, changed, getUnitData, selection = null) {
        if (selection && !selection.allowGold) return 'SCRIPT_NOTHING_TO_COLLECT';
        const library = this.library?.titanGift;
        if (!library) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let controls;
        try { controls = JSON.parse(this.storage.get('heroTitanGift:order:controls') || '{}'); } catch { controls = {}; }
        if (selection) controls = selection.controls ?? {};
        let count = 0;
        const initialHeroes = await getUnitData('hero');
        if (token.stopped) return;
        let savedOrder;
        try { savedOrder = JSON.parse(this.storage.get('heroTitanGift:order') || '[]'); } catch { savedOrder = []; }
        const ids = selection ? selection.ids.map(Number) : [...new Set([...(Array.isArray(savedOrder) ? savedOrder.map(Number) : []),
            ...Object.values(initialHeroes).sort((a, b) => Number(b.power || 0) - Number(a.power || 0)).map(hero => Number(hero.id))])];
        for (const id of ids) {
            if (token.stopped) return;
            if (controls?.[id]?.gift === false) continue;
            while (!token.stopped) {
                const heroes = await getUnitData('hero');
                if (token.stopped) return;
                const hero = heroes?.[id];
                const level = Number(hero?.titanGiftLevel);
                if (!hero || !Number.isSafeInteger(level) || level < 0) throw new Error('SCRIPT_API_ERROR');
                if (level >= 30) break;
                const cost = library[level + 1]?.cost;
                const goldCost = Number(cost?.gold), resourceCost = Number(cost?.consumable?.[24]);
                if (!Number.isSafeInteger(goldCost) || goldCost < 0 || !Number.isSafeInteger(resourceCost) || resourceCost < 0)
                    throw new Error('SCRIPT_LIBRARY_NOT_READY');
                const user = await this.api.call('userGetInfo');
                if (token.stopped) return;
                const inventory = await this.api.call('inventoryGet');
                if (token.stopped) return;
                const gold = Number(user?.gold), resource = Number(inventory?.consumable?.[24] ?? 0);
                if (!Number.isSafeInteger(gold) || gold < 0 || !Number.isSafeInteger(resource) || resource < 0) throw new Error('SCRIPT_API_ERROR');
                if (gold < goldCost || resource < resourceCost) break;
                await this.api.call('heroTitanGiftLevelUp', { heroId: id });
                changed();
                if (token.stopped) return;
                const updated = await getUnitData('hero');
                if (token.stopped) return;
                if (Number(updated?.[id]?.titanGiftLevel) !== level + 1) throw new Error('SCRIPT_API_ERROR');
                this.heroes[id]?.update(updated[id]);
                report('SCRIPT_SKILLS_UPGRADED', ++count);
            }
        }
        if (!count) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async cosmetics(kind, settings, report, token, changed, getUnitData, selection = null) {
        function upgradeCost(cost, inventory, user) {
            if (!cost || typeof cost !== 'object' || Array.isArray(cost) || !Object.keys(cost).length) return null;
            const entries = [];
            for (const [type, value] of Object.entries(cost)) {
                if (/^(starmoney|emeralds?)$/i.test(type)) return null;
                if (value && typeof value === 'object' && !Array.isArray(value)) {
                    if (!Object.keys(value).length) return null;
                    for (const [id, amount] of Object.entries(value)) {
                        const required = Number(amount), available = Number(inventory?.[type]?.[id]);
                        if (!Number.isFinite(required) || required < 0 || !Number.isFinite(available) || available < required) return null;
                        entries.push({ owner: inventory, type, id, amount: required });
                    }
                } else {
                    const required = Number(value), available = Number(user?.[type]);
                    if (type === 'gold' && selection && !selection.allowGold && required > 0) return null;
                    if (!Number.isFinite(required) || required < 0 || !Number.isFinite(available) || available < required) return null;
                    entries.push({ owner: user, type, id: null, amount: required });
                }
            }
            return entries;
        }
        const count = selection ? Infinity : Number(settings.levels ?? 0);
        if (!selection && (!Number.isSafeInteger(count) || count <= 0)) throw new Error('SCRIPT_UPGRADE_INVALID_LIMIT');
        const titan = kind === 'titanArtifact', skin = kind === 'heroSkin';
        const library = this.library;
        const unitDefinitions = titan ? library?.titan : library?.hero;
        const definitions = skin ? library?.skin : titan ? library?.titanArtifact : library?.artifact;
        if (!unitDefinitions || !definitions) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const units = await getUnitData(titan ? 'titan' : 'hero');
        if (token.stopped) return;
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return;
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return;
        if (!units || !inventory || !user) throw new Error('SCRIPT_UPGRADE_NO_DATA');
        const ranked = Object.values(units).filter(unit => unit && Number(unit.id) > 0 &&
            (titan || Number(unit.id) < 6000) && unit.power != null && Number.isFinite(Number(unit.power)))
            .sort((a, b) => Number(b.power) - Number(a.power) || Number(a.id) - Number(b.id));
        const selected = selection ? selection.ids.map(id => units[id]).filter(Boolean) : titan ? ranked : ranked.slice(0, 15);
        let done = 0;
        while (done < count && !token.stopped) {
            let best = null;
            for (const unit of selected) {
                if (!titan && Number(unit.level) < 20) continue;
                for (const [slot, data] of Object.entries((skin ? unit.skins : unit.artifacts) ?? {})) {
                    if (!skin && !data?.star) continue;
                    const level = Number(skin ? data : data?.level);
                    const key = skin ? 'skinLimit' : `artifact${slot}Limit`;
                    const target = selection ? this.limit(selection.controls, unit.id, key) : Infinity;
                    if (!Number.isInteger(level) || level < 0 || level >= target || level >= (skin ? 60 : titan ? 120 : 100) ||
                        best && (selection?.leader || level >= best.level)) continue;
                    const definition = skin ? definitions?.[slot]?.statData?.levels?.[level + 1]
                        : definitions?.type?.[definitions?.id?.[unitDefinitions?.[unit.id]?.artifacts?.[slot]]?.type]?.levels?.[level + 1];
                    const cost = upgradeCost(definition?.cost, inventory, user);
                    if (cost) best = { unit, slot, level, cost };
                }
                if (best && selection?.leader) break;
            }
            if (!best) break;
            const args = titan ? { titanId: best.unit.id, slotId: best.slot }
                : skin ? { heroId: best.unit.id, skinId: best.slot } : { heroId: best.unit.id, slotId: best.slot };
            await this.api.call(titan ? 'titanArtifactLevelUp' : skin ? 'heroSkinUpgrade' : 'heroArtifactLevelUp', args);
            changed();
            for (const cost of best.cost) {
                if (cost.id === null) cost.owner[cost.type] -= cost.amount;
                else cost.owner[cost.type][cost.id] -= cost.amount;
            }
            if (skin) best.unit.skins[best.slot] = best.level + 1;
            else best.unit.artifacts[best.slot].level = best.level + 1;
            report('SCRIPT_COSMETIC_UPGRADED', ++done);
        }
        if (!done && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    }

    async run(settings, report, token, changed, dependencies) {
        this.translate = dependencies.translate;
        const depth = Number(settings.depth);
        if (!Number.isSafeInteger(depth) || depth < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        if (!['leader', 'balance', 'manual'].includes(settings.mode)) throw new Error('SCRIPT_API_ERROR');
        let actions = 0;
        const markChanged = () => { actions++; changed(); };
        if (settings.includeHeroArtifacts)
            await this.openArtifactChests({ limit: 0 }, report, token, markChanged);
        if (settings.includeAscension && !token.stopped)
            await this.openAscensionChests({ limit: 0 }, report, token, markChanged);
        if (!['all', 'max', 'evolution', 'none'].includes(settings.buySoulsMode) ||
            !['all', 'max', 'evolution', 'none'].includes(settings.farmSoulsMode)) throw new Error('SCRIPT_API_ERROR');
        if (settings.buySoulsMode !== 'none' && !token.stopped) await this.buySoulStones(settings.buySoulsMode, report, token, markChanged);
        if (token.stopped) return;
        await this.refresh();
        const allHeroes = Object.values(this.heroes);
        if (settings.farmSoulsMode !== 'none' && settings.allowEnergy) {
            report('SCRIPT_OPTION_FARMSOULS');
            await this.farmSoulStones(allHeroes, settings.farmSoulsMode, report, token, markChanged);
        }
        if (token.stopped) return;
        await this.evolve(allHeroes, token, markChanged, settings.allowGold);
        if (token.stopped) return;
        await this.exchangeSoulStones(report, token, markChanged);
        if (token.stopped) return;
        if (settings.mode === 'manual') return actions ? undefined : 'SCRIPT_NOTHING_TO_COLLECT';
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return;
        const selected = this.selection(depth, Number(user?.level));
        const heroes = selected.heroes;
        const selection = { ids: heroes.map(hero => hero.id), controls: selected.controls,
            leader: settings.mode === 'leader', allowGold: settings.allowGold };
        if (settings.experience && !token.stopped)
            await this.experienceSelected(heroes, selected.controls, selection.leader,
                settings.allowGold, dependencies.Experience, report, token, markChanged);
        if ((settings.equipment || settings.buyGear || settings.farmGear) && !token.stopped) {
            report('SCRIPT_OPTION_EQUIPMENT');
            const needsGear = heroes.filter(hero => this.limit(selected.controls, hero.id, 'colorLimit') > Number(hero.properties.color));
            if (settings.buyGear) {
                report('SCRIPT_OPTION_BUYGEAR');
                await this.buyNeededGear(needsGear, settings.allowGold, token, markChanged);
            }
            for (const hero of heroes) {
                if (token.stopped) break;
                const colors = Object.keys(this.library?.hero?.[hero.id]?.color ?? {}).map(Number).filter(Number.isSafeInteger);
                if (!colors.length) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                const target = Math.min(this.limit(selected.controls, hero.id, 'colorLimit'), Math.max(...colors));
                if (target && (settings.equipment || settings.farmGear)) await this.equipment(hero, target, dependencies.campaign, settings.allowGold,
                    settings.farmGear && settings.allowEnergy, report, token, markChanged, settings.equipment);
            }
        }
        if (settings.skills && !token.stopped)
            await this.skills(settings, report, token, markChanged, dependencies.getUnitData, dependencies.syncSkillPoints, dependencies.skillPrice, selection);
        if (settings.glyphs && !token.stopped) { report('SCRIPT_OPTION_GLYPHS'); await this.glyphs(heroes, settings.allowGold, token, markChanged); }
        if (settings.ascension && !token.stopped) { report('NAV_HERO_ASCENSION'); await this.ascensions(heroes, settings.allowGold, token, markChanged); }
        if (settings.roleAscension && !token.stopped) { report('SCRIPT_OPTION_ROLEASCENSION'); await this.roleAscensions(heroes, settings.allowGold, token, markChanged); }
        if (settings.titanGift && !token.stopped)
            await this.titanGift(report, token, markChanged, dependencies.getUnitData, selection);
        if (settings.skins && !token.stopped)
            await this.cosmetics('heroSkin', settings, report, token, markChanged, dependencies.getUnitData, selection);
        if (settings.artifacts && !token.stopped) {
            report('SCRIPT_OPTION_ARTIFACTS');
            for (const hero of heroes) {
                for (let slot = 0; slot < 3 && !token.stopped; slot++) {
                    this.limit(selected.controls, hero.id, `artifact${slot}Limit`);
                    await this.evolveArtifact(hero, slot, settings.allowPurchase, token, markChanged);
                }
            }
            if (!token.stopped)
                await this.cosmetics('heroArtifact', settings, report, token, markChanged, dependencies.getUnitData, selection);
        }
        if (!actions && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
}
