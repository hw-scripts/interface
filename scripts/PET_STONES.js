async parameters => {
    const { report, token, changed, allowPurchase } = parameters;
    const heroes = theGame.lib?.hero;
    const gear = theGame.lib?.inventoryItem?.petGear;
    if (!heroes || !gear) throw new Error('SCRIPT_LIBRARY_NOT_READY');
    const inventory = await gameApi.call('inventoryGet');
    const user = await gameApi.call('userGetInfo');
    let gold = Number(user?.gold);
    if (!Number.isFinite(gold) || gold < 0 || !inventory?.consumable) throw new Error('SCRIPT_API_ERROR');
    let done = 0;
    while (!token.stopped) {
        const pets = await getUnitData('pet');
        if (token.stopped) break;
        const ranked = Object.values(pets).filter(pet => Number.isFinite(Number(pet.power)))
            .sort((a, b) => Number(a.power) - Number(b.power) || Number(a.id) - Number(b.id));
        let choice;
        for (const pet of ranked) {
            const items = heroes[pet.id]?.color?.[pet.color]?.items;
            if (!Array.isArray(items)) continue;
            for (let slot = 0; slot < items.length; slot++) {
                const definition = gear[items[slot]];
                if (!definition || Number(pet.level) < Number(definition.petLevel)) continue;
                if (!Object.hasOwn(pet.slots ?? {}, slot)) {
                    const available = Number(inventory.petGear?.[definition.id] ?? 0);
                    if (available > 0) {
                        choice = { petId: pet.id, slot, gearId: definition.id, insert: true, useUnlock: false };
                        break;
                    }
                    const cost = definition.unlockCost;
                    const entries = cost?.consumable && Object.entries(cost.consumable);
                    if (allowPurchase && cost && Object.keys(cost).length === 1 && entries?.length && entries.every(([id, amount]) =>
                        Number.isSafeInteger(Number(amount)) && Number(amount) > 0 && Number(inventory.consumable[id] ?? 0) >= Number(amount))) {
                        choice = { petId: pet.id, slot, insert: true, useUnlock: true, unlockCost: entries };
                        break;
                    }
                    continue;
                }
                const level = Number(pet.slots[slot]), costs = definition.levels2;
                if (!Number.isInteger(level) || level < 1 || !costs) continue;
                const amount = Number(costs.consumableCost?.[level - 1]);
                const price = Number(costs.costGold?.[level - 1]);
                const resource = Number(costs.consumableId);
                if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isFinite(price) || price < 0 ||
                    !Number.isSafeInteger(resource) || Number(inventory.consumable[resource] ?? 0) < amount || gold < price) continue;
                choice = { petId: pet.id, slot, level, resource, amount, price };
                break;
            }
            if (choice) break;
        }
        if (!choice) break;
        if (choice.insert)
            await gameApi.call('pet_insertItem', { petId: choice.petId, slot: choice.slot, useUnlock: choice.useUnlock });
        else
            await gameApi.call('pet_levelUpItem', { petId: choice.petId, slot: choice.slot, paid: false });
        changed();
        if (choice.insert && choice.useUnlock)
            for (const [id, amount] of choice.unlockCost) inventory.consumable[id] -= Number(amount);
        else if (choice.insert) inventory.petGear[choice.gearId]--;
        else {
            inventory.consumable[choice.resource] = Number(inventory.consumable[choice.resource] ?? 0) - choice.amount;
            gold -= choice.price;
        }
        const updated = await getUnitData('pet');
        if (choice.insert ? !Object.hasOwn(updated?.[choice.petId]?.slots ?? {}, choice.slot)
            : Number(updated?.[choice.petId]?.slots?.[choice.slot]) !== choice.level + 1)
            throw new Error('SCRIPT_API_ERROR');
        report('SCRIPT_COSMETIC_UPGRADED', ++done);
    }
    if (!done && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
}
