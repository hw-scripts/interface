class InterfaceActivityExchange {
	static exchangeColorGroup(item, colorDefinitions) {
		const tier = [item?.color, item?.tier, item?.heroColor]
			.map(Number).find(value => Number.isInteger(value) && value > 0);
		if (!tier || !colorDefinitions?.[tier]) return null;
		const ident = String(colorDefinitions[tier].ident ?? '').toLowerCase();
		const names = ['white', 'green', 'blue', 'violet', 'orange', 'red', 'brown'];
		const index = names.findIndex(name => ident.includes(name) || (name === 'white' && /gray|grey/.test(ident)) || (name === 'violet' && ident.includes('purple')));
		return index < 0 ? null : index;
	}

	static calculateHeroEquipmentProtection(heroes, heroLibrary, items, inventory) {
		if (!heroes || typeof heroes !== 'object' || !heroLibrary || !items) throw new Error('Missing hero or equipment data');
		const demand = new Map();
		const ownedHeroes = Object.values(heroes).filter(hero => hero && Number(hero.id) > 0 && Number(hero.id) < 6000);
		if (!ownedHeroes.length) throw new Error('No owned heroes available for equipment calculation');
		if (ownedHeroes.some(hero => hero.power == null || !Number.isFinite(Number(hero.power)))) {
			throw new Error('Missing hero power for equipment calculation');
		}
		ownedHeroes.sort((a, b) => Number(b.power) - Number(a.power) || Number(a.id) - Number(b.id));
		for (const hero of ownedHeroes.slice(0, 15)) {
			const current = Number(hero.color);
			const tiers = heroLibrary[hero.id]?.color;
			if (!Number.isInteger(current) || !tiers || !tiers[current]) throw new Error(`Missing equipment tiers for hero ${hero.id}`);
			for (const [tierId, tier] of Object.entries(tiers)) {
				const level = Number(tierId);
				if (!Number.isInteger(level) || level < current) continue;
				if (!tier?.items || typeof tier.items !== 'object') throw new Error(`Missing equipment slots for hero ${hero.id}, tier ${tierId}`);
				for (const [slotId, itemId] of Object.entries(tier.items)) {
					if (level === current && Object.prototype.hasOwnProperty.call(hero.slots ?? {}, slotId)) continue;
					if (!(Number(itemId) > 0)) continue;
					const key = `gear:${itemId}`;
					demand.set(key, (demand.get(key) || 0) + 1);
				}
			}
		}
		const protectedItems = {};
		function reserve(type, id, amount, parents = new Set()) {
			const key = `${type}:${id}`;
			if (parents.has(key)) throw new Error(`Circular equipment recipe: ${key}`);
			if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error(`Invalid equipment demand: ${key}`);
			const available = Math.max(0, (Number(inventory[type]?.[id]) || 0) - (protectedItems[type]?.[id] || 0));
			const used = Math.min(available, amount);
			if (used) {
				protectedItems[type] ??= {};
				protectedItems[type][id] = (protectedItems[type][id] || 0) + used;
			}
			const missing = amount - used;
			if (!missing || type === 'fragmentGear' || type === 'fragmentScroll') return;
			if (type !== 'gear' && type !== 'scroll') throw new Error(`Unknown equipment component: ${key}`);
			const item = items[type]?.[id];
			if (!item) throw new Error(`Missing equipment definition: ${key}`);
			const next = new Set(parents).add(key);
			const recipe = item.craftRecipe;
			const components = Object.entries(recipe ?? {}).filter(([componentType]) => componentType !== 'gold');
			if (components.length) {
				for (const [componentType, entries] of components) {
					if (!entries || typeof entries !== 'object') throw new Error(`Invalid equipment recipe: ${key}`);
					for (const [componentId, quantity] of Object.entries(entries)) reserve(componentType, componentId, missing * Number(quantity), next);
				}
			} else if (item.fragmentMergeCost?.fragmentCount != null) {
				const fragments = Number(item.fragmentMergeCost.fragmentCount);
				if (!Number.isSafeInteger(fragments) || fragments <= 0) throw new Error(`Invalid fragment recipe: ${key}`);
				reserve(type === 'gear' ? 'fragmentGear' : 'fragmentScroll', id, missing * fragments, next);
			}
		}
		for (const [key, count] of demand) reserve('gear', key.slice(5), count);
		return protectedItems;
	}

	static planActivityExchange(inventory, items, colors, reserves, target, maxActivity, protectedItems = {}) {
		const candidates = [];
		for (const type of ['gear', 'scroll']) {
			for (const [inventoryType, valueKey] of [[type, 'enchantValue'], [type === 'gear' ? 'fragmentGear' : 'fragmentScroll', 'fragmentEnchantValue']]) {
				for (const [id, count] of Object.entries(inventory[inventoryType] ?? {})) {
					const item = items[type]?.[id];
					const group = InterfaceActivityExchange.exchangeColorGroup(item, colors);
					const value = Number(item?.[valueKey]);
					const available = Math.max(0, Math.floor(Number(count)) - (protectedItems[inventoryType]?.[id] || 0) - (reserves[group] ?? Infinity));
					if (group === null || !Number.isFinite(value) || value <= 0 || !Number.isSafeInteger(available) || !available) continue;
					candidates.push({ id, type: inventoryType, group, value, available });
				}
			}
		}
		candidates.sort((a, b) => a.group - b.group || b.available - a.available || a.type.localeCompare(b.type) || Number(a.id) - Number(b.id));
		const selected = {};
		let activity = 0;
		for (const item of candidates) {
			if (activity >= target) break;
			const desired = Math.ceil((target - activity) / item.value);
			const allowed = Math.floor((maxActivity - activity) / item.value);
			const amount = Math.min(item.available, desired, allowed);
			if (amount <= 0) continue;
			(selected[item.type] ??= {})[item.id] = amount;
			activity += amount * item.value;
		}
		return { items: selected, activity, eligibleCount: candidates.length,
			minItemValue: candidates.length ? Math.min(...candidates.map(item => item.value)) : null };
	}

}
