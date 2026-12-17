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

    update(properties, sources = null) {
        const next = InterfaceGameUnit.snapshot(properties);
        if (next.id !== this.id) throw new RangeError('Cannot change unit ID');
        if (sources) {
            if (!sources.api || typeof sources.api.call !== 'function' || !sources.assets || typeof sources.assets.getUnitIconUrl !== 'function')
                throw new TypeError('Game API and asset provider are required');
            this.#api = sources.api;
            this.#assets = sources.assets;
        }
        this.#properties = next;
        this.#image = undefined;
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
}

class InterfaceTitan extends InterfaceGameUnit {
    static kind = 'titan';
    static readMethod = 'titanGetAll';
}

class InterfacePet extends InterfaceGameUnit {
    static kind = 'pet';
    static readMethod = 'pet_getAll';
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
