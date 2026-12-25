// Game state and assets are supplied by the integration, so models remain usable
// without a palette, a browser panel, or a particular execution engine.
class InterfaceGameUnit {
    #api;
    #assets;
    #properties;
    #image;
    #revision = 0;

    constructor({ properties, api, assets }) {
        if (new.target === InterfaceGameUnit) throw new TypeError('InterfaceGameUnit is abstract');
        if (!api || typeof api.call !== 'function') throw new TypeError('A game API is required');
        if (!assets || typeof assets.getUnitIconUrl !== 'function') throw new TypeError('A game asset provider is required');
        this.#api = api;
        this.#assets = assets;
        this.#properties = InterfaceGameUnit.snapshot(properties);
    }

    static snapshot(properties) {
        if (!properties || typeof properties !== 'object' || Array.isArray(properties))
            throw new TypeError('Unit properties must be an object');
        const id = Number(properties.id);
        if (!Number.isSafeInteger(id) || id <= 0) throw new TypeError('Unit ID must be a positive integer');
        return structuredClone({ ...properties, id });
    }

    get id() { return this.#properties.id; }
    get kind() { return this.constructor.kind; }
    // Return a snapshot so callers cannot silently change cached game state.
    get properties() { return structuredClone(this.#properties); }

    isFullyUpgraded() { return false; }

    hasMaxLevel(teamLevel, library) {
        const level = Number(this.#properties.level);
        if (!Number.isSafeInteger(teamLevel) || teamLevel <= 0 || !Number.isSafeInteger(level)) return false;
        const levels = Object.keys(library?.level?.[this.kind] ?? {}).map(Number).filter(Number.isSafeInteger);
        const maximum = levels.length ? Math.min(teamLevel, Math.max(...levels)) : teamLevel;
        return level >= maximum;
    }

    skinsMaxed(library) {
        const skins = this.#properties.skins;
        if (!skins || typeof skins !== 'object' || !Object.keys(skins).length) return false;
        return Object.entries(skins).every(([id, value]) => {
            const level = Number(value), levels = library?.skin?.[id]?.statData?.levels;
            return Number.isSafeInteger(level) && level >= 0 && levels &&
                (level === 0 || levels[level] != null) && levels[level + 1] == null;
        });
    }

    callGame(method, args) { return this.#api.call(method, args); }

    update(properties, sources = null) {
        const next = InterfaceGameUnit.snapshot(properties);
        if (next.id !== this.id) throw new RangeError('Cannot change unit ID');
        if (sources) {
            if (!sources.api || typeof sources.api.call !== 'function' || !sources.assets || typeof sources.assets.getUnitIconUrl !== 'function')
                throw new TypeError('Game API and asset provider are required');
            if (this.#assets !== sources.assets) this.#image = undefined;
            this.#api = sources.api;
            this.#assets = sources.assets;
        }
        this.#properties = next;
        this.#revision++;
        return this;
    }

    async refresh() {
        const revision = this.#revision;
        const units = await this.#api.call(this.constructor.readMethod);
        if (this.#revision !== revision) return this;
        if (!units || typeof units !== 'object') throw new Error('Invalid unit response');
        const properties = Object.values(units).find(unit => Number(unit?.id) === this.id);
        if (!properties) throw new Error(`Unit ${this.kind}:${this.id} is unavailable`);
        return this.update(properties);
    }

    async getImageUrl() {
        if (!this.#image) {
            const request = Promise.resolve().then(() => this.#assets.getUnitIconUrl(this.kind, this.id));
            this.#image = request;
            try {
                const url = await request;
                if (!url && this.#image === request) this.#image = undefined;
                return url;
            } catch (error) {
                if (this.#image === request) this.#image = undefined;
                throw error;
            }
        }
        return this.#image;
    }
}

class InterfaceHero extends InterfaceGameUnit {
    static kind = 'hero';
    static readMethod = 'heroGetAll';

    isFullyUpgraded(library, teamLevel) {
        const state = this.properties;
        if (!this.hasMaxLevel(teamLevel, library) || Number(state.level) >= 20 && !this.skinsMaxed(library)) return false;
        const colors = library?.hero?.[this.id]?.color;
        const items = colors?.[state.color]?.items;
        if (!Array.isArray(items) || !state.slots || typeof state.slots !== 'object') return false;
        for (let slot = 0; slot < items.length; slot++) {
            const gear = library?.inventoryItem?.gear?.[items[slot]];
            if (!gear || !Number.isFinite(Number(gear.heroLevel))) return false;
            if (!Object.hasOwn(state.slots, slot) && Number(gear.heroLevel) <= Number(state.level)) return false;
        }
        if (items.every((_, slot) => Object.hasOwn(state.slots, slot)) && colors[Number(state.color) + 1]) return false;
        if (!state.skills || typeof state.skills !== 'object' || !library?.skill) return false;
        for (const [id, value] of Object.entries(state.skills)) {
            if (!library.skill[id]) return false;
            const tier = Number(library.skill[id].tier), level = Number(value);
            if (!Number.isInteger(tier) || tier < 1 || tier > 4) continue;
            if (!Number.isInteger(level) || level < 0) return false;
            if (Number(state.color) >= [1, 2, 4, 7][tier - 1] &&
                level < Math.max(0, Number(state.level) - [0, 0, 20, 40][tier - 1])) return false;
        }
        const runeLevels = library?.rune?.level, tiers = library?.rune?.tier;
        if (!Array.isArray(runeLevels) || !Array.isArray(tiers) || !state.runes) return false;
        const maximum = Number(runeLevels.filter(level => Number(level.heroLevel) <= Number(state.level)).at(-1)?.enchantValue);
        if (!Number.isFinite(maximum)) return false;
        for (const tier of tiers) {
            if (Number(state.color) < Number(tier.color)) continue;
            const value = Number(state.runes[tier.id]);
            if (!Number.isFinite(value) || value < maximum) return false;
        }
        const gift = Number(state.titanGiftLevel);
        if (!Number.isSafeInteger(gift) || gift < 0 || !library?.titanGift || library.titanGift[gift + 1]) return false;
        const artifacts = state.artifacts;
        const ids = library?.hero?.[this.id]?.artifacts;
        if (Number(state.level) >= 20 && (!artifacts || !Array.isArray(ids))) return false;
        for (let slot = 0; Number(state.level) >= 20 && slot < ids.length; slot++) {
            const definition = library?.artifact?.id?.[ids[slot]];
            const type = library?.artifact?.type?.[definition?.type];
            if (!type) return false;
            if (Number(state.level) < Number(type.minHeroLevel)) continue;
            const artifact = artifacts[slot];
            if (!artifact || Number(artifact.star) <= 0) return false;
            const levels = type.levels;
            const level = Number(artifact.level);
            if (!levels || !Number.isSafeInteger(level) || level < 0 || levels[level + 1]) return false;
        }
        if (!library?.heroAscension?.id || !library?.heroAscension?.node) return false;
        const ascension = library.heroAscension.id[this.id];
        if (ascension) {
            if (!Array.isArray(ascension.nodes) || !Array.isArray(ascension.graphData)) return false;
            for (const rank of ascension.nodes) {
                if (Number(state.color) < Number(rank.minHeroColor)) continue;
                const unlocked = state.ascensions?.[rank.rank] ?? [];
                const graph = ascension.graphData.find(item => Number(item.rank) === Number(rank.rank));
                if (!Array.isArray(unlocked) || !Array.isArray(rank.nodes) || !Array.isArray(graph?.nodeParents)) return false;
                for (let i = 0; i < rank.nodes.length; i++) {
                    const node = library.heroAscension.node[rank.nodes[i]], parent = graph.nodeParents[i];
                    if (!node || !Number.isInteger(parent)) return false;
                    if (!node.isEmptySkillNode && !node.unlockRequirement && node.cost && !unlocked.includes(i) &&
                        (parent < 0 || unlocked.includes(parent))) return false;
                }
            }
        }
        return true;
    }

    async evolve() {
        return this.callGame('heroEvolve', { heroId: this.id });
    }

    async insertItem(slot) {
        return this.callGame('heroInsertItem', { heroId: this.id, slot });
    }

    async promote() {
        return this.callGame('heroPromote', { heroId: this.id });
    }

    async enchantRune(tier, items) {
        return this.callGame('heroEnchantRune', { heroId: this.id, tier, items });
    }

    async evolveArtifact(slotId) {
        return this.callGame('heroArtifactEvolve', { heroId: this.id, slotId });
    }

    async unlockAscension(nodeIndex, ascensionRank) {
        return this.callGame('heroAscension_unlock', { heroId: this.id, nodeIndex, ascensionRank });
    }
}

class InterfaceTitan extends InterfaceGameUnit {
    static kind = 'titan';
    static readMethod = 'titanGetAll';

    isFullyUpgraded(library, teamLevel) {
        if (!this.hasMaxLevel(teamLevel, library) || !this.skinsMaxed(library)) return false;
        const state = this.properties, ids = library?.titan?.[this.id]?.artifacts;
        if (!state.artifacts || !Array.isArray(ids)) return false;
        for (let slot = 0; slot < ids.length; slot++) {
            const artifact = state.artifacts[slot];
            if (!artifact || !Number.isSafeInteger(Number(artifact.star))) return false;
            if (Number(artifact.star) <= 0) continue;
            const definition = library?.titanArtifact?.id?.[ids[slot]];
            const levels = library?.titanArtifact?.type?.[definition?.type]?.levels;
            const level = Number(artifact.level);
            if (!levels || !Number.isSafeInteger(level) || level < 0 || levels[level + 1]) return false;
        }
        return true;
    }

    async addExperience(amount) {
        return this.callGame('consumableUseTitanXp', { titanId: this.id, libId: 20, amount });
    }

    async upgradeSkin(skinId) {
        return this.callGame('titanSkinUpgrade', { titanId: this.id, skinId, paid: false });
    }

    async evolve() {
        return this.callGame('titanEvolve', { titanId: this.id });
    }

    async upgradeArtifact(slotId) {
        return this.callGame('titanArtifactLevelUp', { titanId: this.id, slotId });
    }

    async evolveArtifact(slotId) {
        return this.callGame('titanArtifactEvolve', { titanId: this.id, slotId });
    }
}

class InterfacePet extends InterfaceGameUnit {
    static kind = 'pet';
    static readMethod = 'pet_getAll';

    isFullyUpgraded(library, teamLevel) {
        if (!this.hasMaxLevel(teamLevel, library)) return false;
        const state = this.properties, colors = library?.hero?.[this.id]?.color;
        const items = colors?.[state.color]?.items, gear = library?.inventoryItem?.petGear;
        if (!Array.isArray(items) || !items.length || !gear || !state.slots || typeof state.slots !== 'object') return false;
        let readyToPromote = true;
        for (let slot = 0; slot < items.length; slot++) {
            const item = gear[items[slot]], costs = item?.levels2?.consumableCost;
            if (!item || !Array.isArray(costs) || !Number.isFinite(Number(item.petLevel))) return false;
            const value = Number(state.slots[slot]);
            const complete = Object.hasOwn(state.slots, slot) && Number.isSafeInteger(value) && value >= costs.length + 1;
            if (!complete) {
                readyToPromote = false;
                if (Number(state.level) >= Number(item.petLevel)) return false;
            }
        }
        return !(readyToPromote && colors[Number(state.color) + 1]);
    }

    async addExperience(amount) {
        return this.callGame('consumableUsePetXp', { petId: this.id, libId: 85, amount });
    }

    async insertStone(slot, useUnlock) {
        return this.callGame('pet_insertItem', { petId: this.id, slot, useUnlock });
    }

    async upgradeStone(slot) {
        return this.callGame('pet_levelUpItem', { petId: this.id, slot, paid: false });
    }

    async promote() {
        return this.callGame('pet_promote', { petId: this.id });
    }

    async evolve() {
        return this.callGame('pet_evolve', { petId: this.id });
    }
}

class InterfaceCollection extends Array {
    #unitType;
    #revision = 0;

    constructor(unitType) {
        super();
        if (typeof unitType !== 'function' || !(unitType.prototype instanceof InterfaceGameUnit))
            throw new TypeError('A game unit class is required');
        this.#unitType = unitType;
    }

    // Array operations such as filter and map return ordinary arrays.
    static get [Symbol.species]() { return Array; }

    async refresh({ api, assets }) {
        if (!api || typeof api.call !== 'function') throw new TypeError('A game API is required');
        if (!assets || typeof assets.getUnitIconUrl !== 'function') throw new TypeError('A game asset provider is required');
        const revision = ++this.#revision;
        const response = await api.call(this.#unitType.readMethod);
        if (revision !== this.#revision) return this;
        if (!response || typeof response !== 'object') throw new TypeError('Invalid unit response');

        // Validate the complete response before changing the collection.
        const snapshots = Object.values(response).map(properties => InterfaceGameUnit.snapshot(properties));
        const ids = new Set();
        for (const properties of snapshots) {
            if (properties.id >= 4294967295 || ids.has(properties.id)) throw new TypeError('Invalid or duplicate unit ID');
            ids.add(properties.id);
        }
        const units = snapshots.map(properties => {
            const existing = this[properties.id];
            return { properties, unit: existing instanceof this.#unitType ? existing : new this.#unitType({ properties, api, assets }) };
        });
        this.length = 0;
        for (const { properties, unit } of units) {
            unit.update(properties, { api, assets });
            this[unit.id] = unit;
        }
        return this;
    }
}

const interfaceHeroes = new InterfaceCollection(InterfaceHero);
const interfaceTitans = new InterfaceCollection(InterfaceTitan);
const interfacePets = new InterfaceCollection(InterfacePet);

class InterfaceUnitCollections {
    constructor() {
        this.heroes = interfaceHeroes;
        this.titans = interfaceTitans;
        this.pets = interfacePets;
    }
}
