class InterfaceInventoryBoxes {
    static inventoryBoxes(library, inventory = { consumable: {} }) {
        const definitions = library?.inventoryItem?.consumable;
        if (!definitions || !library?.lootBox || !inventory?.consumable) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        return Object.entries(definitions).flatMap(([id, definition]) => {
            const effect = definition?.effectDescription, lootBox = effect?.lootBox;
            const drops = library.lootBox[lootBox]?.dropTable_client?.drop;
            if (definition?.rewardType !== 'lootBox' || !lootBox || Number(definition.hidden) === 1 ||
                !effect.playerChoice && lootBox !== 'ny2026_hero_booster' && !/chest|box|trophy|\u0441\u0443\u043d\u0434\u0443\u043a|\u0441\u043a\u0440\u0438\u043d|\u043d\u0430\u0431\u043e\u0440/i.test(`${lootBox} ${definition.assetTexture ?? ''} ${definition.label ?? ''}`) ||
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
    static allocateInventoryChoices(amount, text, count) {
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

    static allocateByNeeds(amount, choices, settings, units, inventory, library) {
        const equal = indexes => {
            if (!indexes.length) return [];
            return this.allocateInventoryChoices(amount, '', indexes.length)
                .map(({ index, amount }) => ({ index: indexes[index], amount }));
        };
        const random = (indexes, total = amount) => {
            if (!indexes.length) return [];
            const counts = indexes.map(() => 0);
            for (let i = 0; i < total; i++) counts[Math.floor(Math.random() * indexes.length)]++;
            return counts.map((quantity, index) => ({ index: indexes[index], amount: quantity }));
        };
        const indexes = choices.map((_, index) => index);
        const categories = { fragmentHero: 'hero', fragmentTitan: 'titan', fragmentPet: 'pet', ascensionGear: 'hero' };
        const parsed = choices.map(reward => {
            const types = Object.keys(reward);
            if (types.length !== 1 || !categories[types[0]]) return null;
            const entries = Object.entries(reward[types[0]] ?? {});
            if (entries.length !== 1) return null;
            const [id, quantity] = entries[0];
            if (!Number.isSafeInteger(Number(quantity)) || Number(quantity) <= 0) return null;
            return { type: types[0], kind: categories[types[0]], id, quantity: Number(quantity) };
        });
        if (parsed.some(item => !item) || parsed.some(item => item.type !== parsed[0].type)) return random(indexes);
        const kind = parsed[0].kind, mode = settings[`${kind}Mode`] ?? 'equal';
        const owned = units[kind];
        if (!owned) return mode === 'equal' ? equal(indexes) : random(indexes);
        if (parsed[0].type !== 'ascensionGear') {
            const eligible = indexes.filter(index => {
                const unit = owned[parsed[index].id];
                return !unit || Number(unit.star) !== 6;
            });
            // Exact remaining soul costs are not available here; never guess them.
            return mode === 'equal' ? equal(eligible) : random(eligible);
        }
        if (mode === 'equal') return equal(indexes);
        const depth = Number(settings[`${kind}Depth`]);
        if (!Number.isSafeInteger(depth) || depth < 1 || !library?.heroAscension?.id || !library?.heroAscension?.node)
            return random(indexes);
        const ranked = Object.values(owned).filter(unit => Number.isFinite(Number(unit.power)))
            .sort((a, b) => (mode === 'strong' ? Number(b.power) - Number(a.power) : Number(a.power) - Number(b.power)) || Number(a.id) - Number(b.id))
            .slice(0, depth);
        const available = { ...(inventory.ascensionGear ?? {}) };
        const counts = indexes.map(() => 0);
        let left = amount;
        for (const hero of ranked) {
            if (!hero.ascensions || typeof hero.ascensions !== 'object') return random(indexes);
            const ranks = library.heroAscension.id[hero.id]?.nodes;
            if (!Array.isArray(ranks)) return random(indexes);
            const required = {};
            for (const rank of ranks) {
                if (Number(hero.color) < Number(rank.minHeroColor) || !Array.isArray(rank.nodes)) continue;
                const completed = hero.ascensions[rank.rank] ?? [];
                if (!Array.isArray(completed)) return random(indexes);
                for (let position = 0; position < rank.nodes.length; position++) {
                    if (completed.includes(position)) continue;
                    const cost = library.heroAscension.node[rank.nodes[position]]?.cost?.ascensionGear ?? {};
                    for (const [id, quantity] of Object.entries(cost)) required[id] = (required[id] ?? 0) + Number(quantity);
                }
            }
            for (const [id, total] of Object.entries(required)) {
                if (!Number.isFinite(total) || total < 0) return random(indexes);
                const used = Math.min(total, Number(available[id] ?? 0));
                available[id] = Number(available[id] ?? 0) - used;
                let missing = total - used;
                for (const index of indexes.filter(i => parsed[i].id === id)) {
                    const take = Math.min(left, Math.ceil(missing / parsed[index].quantity));
                    counts[index] += take; left -= take; missing -= take * parsed[index].quantity;
                    if (!left || missing <= 0) break;
                }
                if (missing < 0) available[id] += -missing;
                if (!left) break;
            }
            if (!left) break;
        }
        if (left) {
            for (const { index, amount: share } of random(indexes, left)) counts[index] += share;
        }
        return counts.map((quantity, index) => ({ index, amount: quantity }));
    }
}
