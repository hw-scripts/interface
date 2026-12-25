class InterfaceTitanUpgrade {
    constructor(titans, api, assets, library, storage) {
        Object.assign(this, { titans, api, assets, library, storage });
    }

    async refresh() {
        await this.titans.refresh({ api: this.api, assets: this.assets });
    }

    async openSpheres(type, id, method, args, report, token, changed) {
        const inventory = await this.api.call('inventoryGet');
        let remaining = Number(inventory?.[type]?.[id] ?? 0);
        if (!Number.isSafeInteger(remaining) || remaining < 0) throw new Error('SCRIPT_API_ERROR');
        let opened = 0;
        while (remaining && !token.stopped) {
            const amount = remaining >= 100 ? 100 : remaining > 10 ? 10 : 1;
            await this.api.call(method, { ...args, amount });
            changed();
            remaining -= amount;
            opened += amount;
        }
        if (opened) report('SCRIPT_RESOURCE_OPENED', opened);
        return opened;
    }

    async exchangeSoulStones(report, token, changed) {
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return 0;
        const stones = inventory?.fragmentTitan ?? {};
        if (!Object.values(stones).some(count => Number(count) > 0)) return 0;
        await this.refresh();
        if (token.stopped || !Object.entries(stones).some(([id, count]) =>
            Number(count) > 0 && Number(this.titans[id]?.properties.star) === 6)) return 0;
        const result = await this.api.call('inventoryExchangeTitanStones');
        const coins = Number(result?.reward?.coin?.[15]);
        if (!Number.isFinite(coins) || coins <= 0) throw new Error('SCRIPT_SOUL_EXCHANGE_INVALID');
        changed();
        report('SCRIPT_SOUL_EXCHANGE_COINS', coins);
        return 1;
    }

    select(depth, teamLevel) {
        const order = JSON.parse(this.storage.get('titanUpgrade:order') ?? '[]');
        if (!Array.isArray(order)) throw new Error('SCRIPT_API_ERROR');
        const all = Object.values(this.titans).sort((a, b) => Number(b.properties.power) - Number(a.properties.power));
        const titans = [...new Set([...order.map(Number), ...all.map(titan => titan.id)])].map(id => this.titans[id])
            .filter(titan => titan && !titan.isFullyUpgraded(this.library, teamLevel));
        return depth ? titans.slice(0, depth) : titans;
    }

    async evolve(titans, token, changed, allowGold) {
        const stars = this.library?.enum?.titanEvolutionStar;
        if (!stars) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let done = 0;
        for (const titan of titans) {
            while (!token.stopped) {
                const star = Number(titan.properties.star);
                if (!Number.isSafeInteger(star) || star < 1) throw new Error('SCRIPT_API_ERROR');
                const next = stars[star + 1];
                if (!next) break;
                const fragments = Number(next.evolveFragmentCost), gold = Number(next.evolveCost?.gold);
                if (!Number.isSafeInteger(fragments) || fragments < 0 || !Number.isSafeInteger(gold) || gold < 0)
                    throw new Error('SCRIPT_LIBRARY_NOT_READY');
                const inventory = await this.api.call('inventoryGet');
                const user = await this.api.call('userGetInfo');
                if (token.stopped) return done;
                const available = Number(inventory?.fragmentTitan?.[titan.id] ?? 0);
                const availableGold = Number(user?.gold);
                if (!Number.isSafeInteger(available) || available < 0 || !Number.isFinite(availableGold) || availableGold < 0)
                    throw new Error('SCRIPT_API_ERROR');
                if (available < fragments || availableGold < gold || gold > 0 && !allowGold) break;
                await titan.evolve();
                changed();
                await titan.refresh();
                if (Number(titan.properties.star) !== star + 1) throw new Error('SCRIPT_API_ERROR');
                done++;
            }
        }
        return done;
    }

    async experience(titans, leaderFirst, report, token, changed, targetLevel = Infinity, limits = new Map()) {
        const levels = this.library?.level?.titan;
        const potion = this.library?.inventoryItem?.consumable?.[20];
        const xpPerPotion = Number(potion?.rewardAmount);
        if (!levels || potion?.rewardType !== 'titanExperience' || !Number.isSafeInteger(xpPerPotion) || xpPerPotion <= 0)
            throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const user = await this.api.call('userGetInfo');
        const inventory = await this.api.call('inventoryGet');
        const maxLevel = Math.min(Number(user?.level), targetLevel);
        let remaining = Number(inventory?.consumable?.[20] ?? 0), done = 0;
        if (!Number.isSafeInteger(maxLevel) || maxLevel < 1 || !Number.isSafeInteger(remaining) || remaining < 0)
            throw new Error('SCRIPT_API_ERROR');
        while (!token.stopped) {
            const candidates = titans.filter(titan => {
                const state = titan.properties;
                return Number.isInteger(Number(state.level)) && Number(state.level) < Math.min(maxLevel, limits.get(titan.id)?.level ?? Infinity) &&
                    Number.isFinite(Number(state.xp)) && Number.isFinite(Number(levels[Number(state.level) + 1]?.exp));
            });
            if (!leaderFirst) candidates.sort((a, b) => Number(a.properties.level) - Number(b.properties.level));
            const titan = candidates[0];
            if (!titan) break;
            const state = titan.properties;
            const needed = Number(levels[Number(state.level) + 1].exp) - Number(state.xp);
            if (!Number.isSafeInteger(needed) || needed <= 0) throw new Error('SCRIPT_API_ERROR');
            if (!remaining) {
                const current = await this.api.call('inventoryGet');
                const coins = Number(current?.coin?.[15] ?? 0);
                if (!Number.isSafeInteger(coins) || coins < 0) throw new Error('SCRIPT_API_ERROR');
                const shops = await this.api.call('shopGetAll');
                if (token.stopped) return done;
                const offers = [];
                for (const shop of Object.values(shops ?? {})) for (const slot of Object.values(shop?.slots ?? {})) {
                    const reward = slot?.reward, cost = slot?.cost;
                    const quantity = Number(reward?.consumable?.[20]), price = Number(cost?.coin?.[15]);
                    if (slot?.bought || slot?.purchaseDisabled || Number(slot?.staticShopMultiplePurchase) !== 1 ||
                        Object.keys(reward ?? {}).length !== 1 || Object.keys(reward?.consumable ?? {}).length !== 1 ||
                        Object.keys(cost ?? {}).length !== 1 || Object.keys(cost?.coin ?? {}).length !== 1 ||
                        !Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(price) || price <= 0) continue;
                    const amount = Math.min(Math.ceil(Math.ceil(needed / xpPerPotion) / quantity), Math.floor(coins / price),
                        slot.amountAvailable == null ? Infinity : Number(slot.amountAvailable));
                    if (Number.isSafeInteger(amount) && amount > 0)
                        offers.push({ shopId: Number(shop.id), slot: Number(slot.id), cost, reward, amount, quantity, price });
                }
                offers.sort((a, b) => a.price / a.quantity - b.price / b.quantity || a.quantity - b.quantity);
                const offer = offers[0];
                if (!offer) break;
                const { quantity, price, ...args } = offer;
                const result = await this.api.call('shopBuy', args);
                changed();
                const received = Number(result?.consumable?.[20]);
                if (!Number.isSafeInteger(received) || received <= 0) throw new Error('SCRIPT_API_ERROR');
                remaining = received;
                if (token.stopped) return done;
            }
            const amount = Math.min(remaining, Math.ceil(needed / xpPerPotion));
            const result = await titan.addExperience(amount);
            changed();
            if (!(Number(result?.titanXp?.[titan.id]) > 0)) throw new Error('SCRIPT_API_ERROR');
            remaining -= amount;
            await titan.refresh();
            done++;
            report('SCRIPT_COSMETIC_UPGRADED', done, { progressOnly: true });
        }
        if (done) report('SCRIPT_COSMETIC_UPGRADED', done);
        return done;
    }

    async cosmetics(titans, kind, leaderFirst, report, token, changed, targetLevel = Infinity, allowGold = false, targetSlot = null, allowPurchase = false, limits = new Map()) {
        let done = 0;
        while (!token.stopped) {
            const inventory = await this.api.call('inventoryGet');
            const user = await this.api.call('userGetInfo');
            const ordered = [...titans];
            if (!leaderFirst) ordered.sort((a, b) => Number(a.properties.level) - Number(b.properties.level));
            let choice;
            for (const titan of ordered) {
                const state = titan.properties;
                const items = kind === 'skin' ? state.skins : state.artifacts;
                for (const [slot, entry] of Object.entries(items ?? {})) {
                    if (targetSlot !== null && Number(slot) !== targetSlot) continue;
                    if (kind === 'artifact' && Number(entry?.star) <= 0) continue;
                    const level = Number(kind === 'skin' ? entry : entry?.level);
                    const limit = Math.min(targetLevel, (kind === 'skin' ? limits.get(titan.id)?.skin : Infinity) ?? Infinity);
                    if (limit <= 0) continue;
                    if (!Number.isSafeInteger(level) || level < 0 ||
                        level >= limit && !(kind === 'artifact' && Number(entry?.star) === 0)) continue;
                    let cost, evolve = false, purchase = null, star;
                    if (kind === 'skin') cost = this.library?.skin?.[slot]?.statData?.levels?.[level + 1]?.cost;
                    else {
                        const id = this.library?.titan?.[titan.id]?.artifacts?.[slot];
                        const definition = this.library?.titanArtifact?.id?.[id];
                        const type = this.library?.titanArtifact?.type?.[definition?.type];
                        star = Number(entry?.star);
                        if (!Number.isSafeInteger(star) || star < 0) throw new Error('SCRIPT_API_ERROR');
                        const evolution = type?.evolution?.[star + 1];
                        const amount = Number(evolution?.costFragmentsAmount);
                        if (evolution && Number.isSafeInteger(amount) && amount > 0) {
                            const available = Number(inventory?.fragmentTitanArtifact?.[id] ?? 0);
                            if (!Number.isSafeInteger(available) || available < 0) throw new Error('SCRIPT_API_ERROR');
                            const missing = Math.max(0, amount - available);
                            if (missing && allowPurchase) {
                                const shops = await this.api.call('shopGetAll');
                                if (token.stopped) return done;
                                for (const shop of Object.values(shops ?? {})) {
                                    for (const offer of Object.values(shop?.slots ?? {})) {
                                        const reward = offer?.reward, price = offer?.cost;
                                        if (offer?.purchaseDisabled || offer?.bought || Number(offer?.staticShopMultiplePurchase) !== 1 ||
                                            Object.keys(reward ?? {}).length !== 1 || Object.keys(reward?.fragmentTitanArtifact ?? {}).length !== 1 ||
                                            Number(reward?.fragmentTitanArtifact?.[id]) !== 1 || Object.keys(price ?? {}).length !== 1 ||
                                            Object.keys(price?.coin ?? {}).length !== 1) continue;
                                        const [currency, unitPrice] = Object.entries(price.coin)[0];
                                        if (currency !== '18' || !Number.isSafeInteger(Number(unitPrice)) || Number(unitPrice) <= 0 ||
                                            Number(inventory?.coin?.[currency] ?? 0) < missing * Number(unitPrice) ||
                                            offer.amountAvailable != null && Number(offer.amountAvailable) < missing) continue;
                                        purchase = { shopId: Number(shop.id), slot: Number(offer.id), cost: price, reward, amount: missing };
                                        break;
                                    }
                                    if (purchase) break;
                                }
                            }
                            if (!missing || purchase) { cost = { fragmentTitanArtifact: { [id]: amount } }; evolve = true; }
                        }
                        if (!evolve && star > 0) cost = type?.levels?.[level + 1]?.cost;
                    }
                    if (!cost || typeof cost !== 'object' || Array.isArray(cost) || !Object.keys(cost).length) continue;
                    const affordable = purchase || Object.entries(cost).every(([type, value]) => {
                        if (type === 'gold') return allowGold && Number.isFinite(Number(value)) &&
                            Number(value) >= 0 && Number(user?.gold) >= Number(value);
                        if (/^(starmoney|emeralds?)$/i.test(type)) return false;
                        if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
                        const entries = Object.entries(value);
                        return entries.length > 0 && entries.every(([id, amount]) =>
                            Number.isFinite(Number(amount)) && Number(amount) >= 0 &&
                            Number(inventory?.[type]?.[id] ?? 0) >= Number(amount));
                    });
                    if (affordable) { choice = { titan, slot, level, star, evolve, purchase }; break; }
                }
                if (choice) break;
            }
            if (!choice) break;
            if (token.stopped) break;
            if (choice.purchase) {
                await this.api.call('shopBuy', choice.purchase);
                changed();
                if (token.stopped) break;
            }
            if (kind === 'skin') await choice.titan.upgradeSkin(Number(choice.slot));
            else if (choice.evolve) await choice.titan.evolveArtifact(choice.slot);
            else await choice.titan.upgradeArtifact(choice.slot);
            changed();
            await choice.titan.refresh();
            const updated = kind === 'skin' ? choice.titan.properties.skins?.[choice.slot] : choice.titan.properties.artifacts?.[choice.slot];
            if (choice.evolve ? Number(updated?.star) !== choice.star + 1 : Number(kind === 'skin' ? updated : updated?.level) !== choice.level + 1)
                throw new Error('SCRIPT_API_ERROR');
            done++;
            report('SCRIPT_COSMETIC_UPGRADED', done, { progressOnly: true });
        }
        if (done) report('SCRIPT_COSMETIC_UPGRADED', done);
        return done;
    }

    async run(settings, report, token, changed) {
        const depth = Number(settings.depth);
        if (!Number.isSafeInteger(depth) || depth < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        if (!['leader', 'balance', 'manual'].includes(settings.mode)) throw new Error('SCRIPT_API_ERROR');
        let done = 0;
        if (settings.includeTitanSummons) done += await this.openSpheres('coin', 13, 'titanUseSummonCircle', { circleId: 1, paid: false }, report, token, changed);
        if (settings.includeTitanArtifacts && !token.stopped) done += await this.openSpheres('consumable', 55, 'titanArtifactChestOpen', { free: true }, report, token, changed);
        if (!token.stopped) done += await this.exchangeSoulStones(report, token, changed);
        if (token.stopped) return;
        if (settings.mode === 'manual') return done ? undefined : 'SCRIPT_NOTHING_TO_COLLECT';
        await this.refresh();
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return;
        const controls = JSON.parse(this.storage.get('titanUpgrade:order:controls') ?? '{}');
        if (!controls || typeof controls !== 'object' || Array.isArray(controls)) throw new Error('SCRIPT_API_ERROR');
        const titans = this.select(depth, Number(user?.level)), leader = settings.mode === 'leader';
        const limits = new Map(titans.map(titan => [titan.id, {
            level: Number(controls[titan.id]?.levelLimit ?? 0), skin: Number(controls[titan.id]?.skinLimit ?? 0)
        }]));
        if ([...limits.values()].some(value => [value.level, value.skin].some(n => !Number.isSafeInteger(n) || n < 0)))
            throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        for (const value of limits.values()) {
            if (!value.level) value.level = Infinity;
            if (!value.skin) value.skin = Infinity;
        }
        const evolved = await this.evolve(titans, token, changed, settings.allowGold);
        done += evolved;
        if (evolved) report('SCRIPT_COSMETIC_UPGRADED', evolved);
        if (settings.experience && !token.stopped) done += await this.experience(titans, leader, report, token, changed, Infinity, limits);
        if (settings.skins && !token.stopped) done += await this.cosmetics(titans, 'skin', leader, report, token, changed, Infinity, settings.allowGold, null, false, limits);
        if (settings.artifacts && !token.stopped) done += await this.cosmetics(titans, 'artifact', leader, report, token, changed, Infinity, settings.allowGold, null, settings.allowPurchase, limits);
        if (!token.stopped) done += await this.exchangeSoulStones(report, token, changed);
        if (!done && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
}
