class InterfacePetUpgrade {
    constructor(pets, api, assets, library, storage) {
        Object.assign(this, { pets, api, assets, library, storage });
    }

    async refresh() {
        await this.pets.refresh({ api: this.api, assets: this.assets });
    }

    async openEggs(report, token, changed) {
        const inventory = await this.api.call('inventoryGet');
        let remaining = Number(inventory?.consumable?.[90] ?? 0);
        if (!Number.isSafeInteger(remaining) || remaining < 0) throw new Error('SCRIPT_API_ERROR');
        let opened = 0;
        while (remaining && !token.stopped) {
            const amount = remaining >= 100 ? 100 : remaining > 10 ? 10 : 1;
            await this.api.call('pet_chestOpen', { paid: false, amount });
            changed();
            remaining -= amount;
            opened += amount;
        }
        if (opened) report('SCRIPT_RESOURCE_OPENED', opened);
        return opened;
    }

    select(depth, teamLevel) {
        const order = JSON.parse(this.storage.get('petUpgrade:order') ?? '[]');
        if (!Array.isArray(order)) throw new Error('SCRIPT_API_ERROR');
        const all = Object.values(this.pets).sort((a, b) => Number(b.properties.power) - Number(a.properties.power));
        const pets = [...new Set([...order.map(Number), ...all.map(pet => pet.id)])].map(id => this.pets[id])
            .filter(pet => pet && !pet.isFullyUpgraded(this.library, teamLevel));
        return depth ? pets.slice(0, depth) : pets;
    }

    async evolve(pets, token, changed, targetStar = Infinity) {
        const stars = this.library?.enum?.petEvolutionStar;
        if (!stars) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let done = 0;
        for (const pet of pets) {
            while (!token.stopped) {
                const star = Number(pet.properties.star);
                if (!Number.isSafeInteger(star) || star < 1) throw new Error('SCRIPT_API_ERROR');
                if (star >= targetStar) break;
                const next = stars[star + 1];
                if (!next) break;
                const fragments = Number(next.evolveFragmentCost), gold = Number(next.evolveCost?.gold);
                if (!Number.isSafeInteger(fragments) || fragments < 0 || !Number.isSafeInteger(gold) || gold < 0)
                    throw new Error('SCRIPT_LIBRARY_NOT_READY');
                const inventory = await this.api.call('inventoryGet');
                const user = await this.api.call('userGetInfo');
                if (token.stopped) return done;
                const available = Number(inventory?.fragmentPet?.[pet.id] ?? 0);
                const availableGold = Number(user?.gold);
                if (!Number.isSafeInteger(available) || available < 0 || !Number.isFinite(availableGold) || availableGold < 0)
                    throw new Error('SCRIPT_API_ERROR');
                if (available < fragments || availableGold < gold) break;
                await pet.evolve();
                changed();
                await pet.refresh();
                if (Number(pet.properties.star) !== star + 1) throw new Error('SCRIPT_API_ERROR');
                done++;
            }
        }
        return done;
    }

    async experience(pets, leaderFirst, report, token, changed, targetLevel = Infinity, limits = new Map()) {
        const levels = this.library?.level?.pet;
        const potion = this.library?.inventoryItem?.consumable?.[85];
        const xpPerPotion = Number(potion?.rewardAmount);
        if (!levels || potion?.rewardType !== 'petExperience' || !Number.isSafeInteger(xpPerPotion) || xpPerPotion <= 0)
            throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const user = await this.api.call('userGetInfo');
        const inventory = await this.api.call('inventoryGet');
        const maxLevel = Math.min(Number(user?.level), targetLevel);
        let remaining = Number(inventory?.consumable?.[85] ?? 0), done = 0;
        if (!Number.isSafeInteger(maxLevel) || maxLevel < 1 || !Number.isSafeInteger(remaining) || remaining < 0)
            throw new Error('SCRIPT_API_ERROR');
        while (remaining > 0 && !token.stopped) {
            const candidates = pets.filter(pet => {
                const s = pet.properties;
                return Number.isInteger(Number(s.level)) && Number(s.level) < Math.min(maxLevel, limits.get(pet.id)?.level ?? Infinity) &&
                    Number.isFinite(Number(s.xp)) && Number.isFinite(Number(levels[Number(s.level) + 1]?.exp));
            });
            if (!leaderFirst) candidates.sort((a, b) => Number(a.properties.level) - Number(b.properties.level));
            const pet = candidates[0];
            if (!pet) break;
            const state = pet.properties;
            const needed = Number(levels[Number(state.level) + 1].exp) - Number(state.xp);
            if (!Number.isSafeInteger(needed) || needed <= 0) throw new Error('SCRIPT_API_ERROR');
            const amount = Math.min(remaining, Math.ceil(needed / xpPerPotion));
            const result = await pet.addExperience(amount);
            changed();
            if (!(Number(result?.petXp?.[pet.id]) > 0)) throw new Error('SCRIPT_API_ERROR');
            remaining -= amount;
            await pet.refresh();
            done++;
            report('SCRIPT_COSMETIC_UPGRADED', done, { progressOnly: true });
        }
        if (done) report('SCRIPT_COSMETIC_UPGRADED', done);
        return done;
    }

    async stones(pets, leaderFirst, allowPurchase, report, token, changed, targetColor = Infinity, limits = new Map()) {
        const heroes = this.library?.hero, gear = this.library?.inventoryItem?.petGear;
        if (!heroes || !gear) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        let done = 0;
        while (!token.stopped) {
            const inventory = await this.api.call('inventoryGet');
            const user = await this.api.call('userGetInfo');
            if (!inventory?.consumable || !Number.isFinite(Number(user?.gold))) throw new Error('SCRIPT_API_ERROR');
            const ordered = [...pets];
            if (!leaderFirst) ordered.sort((a, b) => Number(a.properties.level) - Number(b.properties.level));
            let choice;
            for (const pet of ordered) {
                const state = pet.properties, items = heroes[pet.id]?.color?.[state.color]?.items;
                if (Number(state.color) >= Math.min(targetColor, limits.get(pet.id)?.color ?? Infinity)) continue;
                if (!Array.isArray(items)) continue;
                for (let slot = 0; slot < items.length; slot++) {
                    const definition = gear[items[slot]];
                    if (!definition || Number(state.level) < Number(definition.petLevel)) continue;
                    if (!Object.hasOwn(state.slots ?? {}, slot)) {
                        if (Number(inventory.petGear?.[definition.id] ?? 0) > 0) { choice = { pet, slot, insert: true, useUnlock: false }; break; }
                        const cost = definition.unlockCost;
                        const entries = cost?.consumable && Object.entries(cost.consumable);
                        if (allowPurchase && cost && Object.keys(cost).length === 1 && entries?.length && entries.every(([id, amount]) =>
                            Number.isSafeInteger(Number(amount)) && Number(amount) > 0 && Number(inventory.consumable[id] ?? 0) >= Number(amount))) {
                            choice = { pet, slot, insert: true, useUnlock: true }; break;
                        }
                    } else {
                        const level = Number(state.slots[slot]), costs = definition.levels2;
                        const amount = Number(costs?.consumableCost?.[level - 1]), gold = Number(costs?.costGold?.[level - 1]);
                        const resource = Number(costs?.consumableId);
                        if (Number.isSafeInteger(level) && level >= 1 && Number.isSafeInteger(amount) && amount >= 0 &&
                            Number.isFinite(gold) && gold >= 0 && Number.isSafeInteger(resource) &&
                            Number(inventory.consumable[resource] ?? 0) >= amount && Number(user.gold) >= gold) {
                            choice = { pet, slot, level, insert: false }; break;
                        }
                    }
                }
                if (choice) break;
            }
            if (!choice) {
                for (const pet of ordered) {
                    const state = pet.properties, colors = heroes[pet.id]?.color;
                    if (Number(state.color) >= Math.min(targetColor, limits.get(pet.id)?.color ?? Infinity)) continue;
                    const items = colors?.[state.color]?.items;
                    if (!colors?.[Number(state.color) + 1] || !Array.isArray(items) || !items.length) continue;
                    const ready = items.every((id, slot) => {
                        const costs = gear[id]?.levels2?.consumableCost;
                        return Array.isArray(costs) && Object.hasOwn(state.slots ?? {}, slot) &&
                            Number(state.slots[slot]) >= costs.length + 1;
                    });
                    if (!ready) continue;
                    if (token.stopped) return done;
                    await pet.promote();
                    changed();
                    await pet.refresh();
                    if (Number(pet.properties.color) !== Number(state.color) + 1) throw new Error('SCRIPT_API_ERROR');
                    done++;
                    choice = { promoted: true };
                    break;
                }
                if (!choice) break;
                continue;
            }
            if (choice.insert) await choice.pet.insertStone(choice.slot, choice.useUnlock);
            else await choice.pet.upgradeStone(choice.slot);
            changed();
            await choice.pet.refresh();
            const slots = choice.pet.properties.slots ?? {};
            if (choice.insert ? !Object.hasOwn(slots, choice.slot) : Number(slots[choice.slot]) !== choice.level + 1)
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
        if (settings.openEggs) done += await this.openEggs(report, token, changed);
        if (token.stopped) return;
        if (settings.mode === 'manual') return done ? undefined : 'SCRIPT_NOTHING_TO_COLLECT';
        await this.refresh();
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return;
        const controls = JSON.parse(this.storage.get('petUpgrade:order:controls') ?? '{}');
        if (!controls || typeof controls !== 'object' || Array.isArray(controls)) throw new Error('SCRIPT_API_ERROR');
        const pets = this.select(depth, Number(user?.level));
        const limits = new Map(pets.map(pet => [pet.id, {
            level: Number(controls[pet.id]?.levelLimit ?? 0), color: Number(controls[pet.id]?.colorLimit ?? 0)
        }]));
        if ([...limits.values()].some(value => [value.level, value.color].some(n => !Number.isSafeInteger(n) || n < 0)))
            throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        for (const value of limits.values()) {
            if (!value.level) value.level = Infinity;
            if (!value.color) value.color = Infinity;
        }
        const evolved = await this.evolve(pets, token, changed);
        if (evolved) report('SCRIPT_COSMETIC_UPGRADED', evolved);
        done += evolved;
        if (settings.experience) done += await this.experience(pets, settings.mode === 'leader', report, token, changed, Infinity, limits);
        if (settings.stones && !token.stopped) done += await this.stones(pets, settings.mode === 'leader', settings.allowPurchase, report, token, changed, Infinity, limits);
        if (!done && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
}
