async parameters => {
    const { report, token, context, changed } = parameters;
    function inventoryBoxes(library, inventory = { consumable: {} }) {
        const definitions = library?.inventoryItem?.consumable;
        if (!definitions || !library?.lootBox || !inventory?.consumable) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        return Object.entries(definitions).flatMap(([id, definition]) => {
            const effect = definition?.effectDescription, lootBox = effect?.lootBox;
            const drops = library.lootBox[lootBox]?.dropTable_client?.drop;
            if (definition?.rewardType !== 'lootBox' || !lootBox || Number(definition.hidden) === 1 ||
                !/chest|box|trophy|\u0441\u0443\u043d\u0434\u0443\u043a|\u0441\u043a\u0440\u0438\u043d|\u043d\u0430\u0431\u043e\u0440/i.test(`${lootBox} ${definition.assetTexture ?? ''} ${definition.label ?? ''}`) ||
                /banner|flag|pattern|tournamentheroesbox|tournamenttitansbox/i.test(lootBox) ||
                /banner|flag|pattern/i.test(definition.assetTexture ?? '') ||
                (Array.isArray(drops) && drops.some(drop => drop?.reward?.banner || drop?.reward?.bannerStone)) ||
                /\u0444\u043b\u0430\u0433|\u043f\u0440\u0430\u043f\u043e\u0440|\u0443\u0437\u043e\u0440|\u0432\u0456\u0437\u0435\u0440\u0443\u043d|\u0440\u0435\u0441\u0443\u0440\u0441\u0430\u043c\u0438 \u0433\u0435\u0440\u043e\u0435\u0432|\u0440\u0435\u0441\u0443\u0440\u0441\u0430\u043c\u0438 \u0442\u0438\u0442\u0430\u043d\u043e\u0432/i.test(definition.label ?? '')) return [];
            const choices = effect.playerChoice === true && Array.isArray(drops) && drops.length &&
                drops.every(drop => drop?.reward && typeof drop.reward === 'object' && Object.keys(drop.reward).length)
                ? drops.map(drop => drop.reward) : null;
            return [{ id, definition, choice: effect.playerChoice === true, choices,
                amount: Number(inventory.consumable[id] ?? 0) }];
        }).sort((a, b) => Number(a.id) - Number(b.id));
    }
    function allocateInventoryChoices(amount, text, count) {
        if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isSafeInteger(count) || count < 1 || typeof text !== 'string')
            throw new RangeError('Invalid inventory distribution');
        const numbers = text.match(/\d+/g) ?? [];
        const weights = text.trim() ? Array.from({ length: count }, (_, i) => BigInt(numbers[i] ?? '0')) : Array(count).fill(1n);
        const sum = weights.reduce((a, b) => a + b, 0n);
        if (sum === 0n) throw new RangeError('Invalid inventory distribution');
        const choices = weights.map((weight, index) => ({ index, amount: Number(BigInt(amount) * weight / sum),
            remainder: BigInt(amount) * weight % sum }));
        let remaining = amount - choices.reduce((total, choice) => total + choice.amount, 0);
        const eligible = choices.filter(choice => choice.remainder > 0n);
        while (remaining-- > 0) {
            const index = Math.floor(Math.random() * eligible.length);
            eligible.splice(index, 1)[0].amount++;
        }
        return choices.map(({ index, amount }) => ({ index, amount }));
    }
    async function openInventoryBoxes(settings, report, token) {
        const distributions = settings.choiceRatios ?? {};
        if (!distributions || typeof distributions !== 'object' || Array.isArray(distributions)) throw new Error('SCRIPT_INVENTORY_CHOICE_INVALID');
        const definitions = inventoryBoxes(theGame.lib);
        for (const box of definitions.filter(box => box.choice && box.choices)) {
            try { allocateInventoryChoices(0, distributions[box.id] ?? '', box.choices.length); }
            catch { throw new Error('SCRIPT_INVENTORY_CHOICE_INVALID'); }
        }
        let opened = 0;
        const seen = new Set();
        while (!token.stopped) {
            const inventory = await gameApi.call('inventoryGet');
            if (token.stopped) return;
            if (!inventory || typeof inventory !== 'object' || Array.isArray(inventory) || !inventory.consumable) throw new Error('SCRIPT_API_ERROR');
            const boxes = inventoryBoxes(theGame.lib, inventory).filter(box => box.amount > 0);
            if (!boxes.length) break;
            const state = JSON.stringify(boxes.map(box => [box.id, box.amount]));
            if (seen.has(state)) throw new Error('SCRIPT_API_ERROR');
            seen.add(state);
            for (const box of boxes) {
                if (token.stopped) return;
                if (!Number.isSafeInteger(box.amount)) throw new Error('SCRIPT_API_ERROR');
                if (box.choice && !box.choices) throw new Error('SCRIPT_LIBRARY_NOT_READY');
                let allocation;
                try { allocation = box.choice ? allocateInventoryChoices(box.amount, distributions[box.id] ?? '', box.choices.length) : null; }
                catch { throw new Error('SCRIPT_INVENTORY_CHOICE_INVALID'); }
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
        }
        if (!opened && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t) => openInventoryBoxes(s, r, t))(parameters, report, token, context);
}
