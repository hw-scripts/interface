async parameters => {
    const { report, token, context, changed } = parameters;
    async function openInventoryBoxes(settings, report, token) {
        for (const kind of ['hero', 'titan', 'pet']) {
            if (!['equal', 'strong', 'weak'].includes(settings[`${kind}Mode`]) ||
                !Number.isSafeInteger(Number(settings[`${kind}Depth`])) || Number(settings[`${kind}Depth`]) < 1)
                throw new Error('SCRIPT_INVENTORY_CHOICE_INVALID');
        }
        let opened = 0;
        const seen = new Set();
        while (!token.stopped) {
            const inventory = await gameApi.call('inventoryGet');
            if (token.stopped) return;
            if (!inventory || typeof inventory !== 'object' || Array.isArray(inventory) || !inventory.consumable) throw new Error('SCRIPT_API_ERROR');
            const boxes = InterfaceInventoryBoxes.inventoryBoxes(theGame.lib, inventory).filter(box => box.amount > 0);
            if (!boxes.length) break;
            const state = JSON.stringify(boxes.map(box => [box.id, box.amount]));
            if (seen.has(state)) throw new Error('SCRIPT_API_ERROR');
            seen.add(state);
            const beforePass = opened;
            for (const box of boxes) {
                if (token.stopped) return;
                if (!Number.isSafeInteger(box.amount)) throw new Error('SCRIPT_API_ERROR');
                if (box.choice && !box.choices) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                let allocation = null;
                if (box.choice) {
                    const currentInventory = opened === beforePass ? inventory : await gameApi.call('inventoryGet');
                    if (token.stopped) return;
                    if (!currentInventory?.consumable) throw new Error('SCRIPT_API_ERROR');
                    const categories = { fragmentHero: 'hero', fragmentTitan: 'titan', fragmentPet: 'pet', ascensionGear: 'hero' };
                    const kinds = new Set(box.choices.flatMap(reward => Object.keys(reward).map(key => categories[key]).filter(Boolean)));
                    const units = {};
                    for (const kind of kinds) {
                        units[kind] = await getUnitData(kind);
                        if (token.stopped) return;
                    }
                    allocation = InterfaceInventoryBoxes.allocateByNeeds(box.amount, box.choices, settings, units, currentInventory, theGame.lib);
                }
                const calls = allocation ?? [{ amount: box.amount }];
                for (const choice of calls) {
                    if (token.stopped) return;
                    if (!choice.amount) continue;
                    const args = { libId: Number(box.id), amount: choice.amount };
                    if (box.choice) args.playerRewardChoiceIndex = choice.index;
                    else args.recursive = true;
                    await gameApi.call('consumableUseLootBox', args);
                    changed();
                    opened += choice.amount;
                    report('SCRIPT_RESOURCE_OPENED', opened);
                }
            }
            if (opened === beforePass) break;
        }
        if (!opened && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t) => openInventoryBoxes(s, r, t))(parameters, report, token, context);
}
