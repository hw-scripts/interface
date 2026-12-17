class InterfaceHeroExperience {
    static levelExperience = [
        25, 30, 40, 60, 80, 100, 130, 150, 180, 180, 210, 220, 220, 230, 240, 270, 280, 290, 290,
        300, 310, 320, 330, 340, 350, 360, 370, 380, 390, 400, 530, 680, 830, 980, 1100, 1400,
        1700, 2000, 2300, 2600, 3000, 3300, 3700, 4100, 4500, 5000, 5400, 5900, 6400, 7000,
        7500, 8100, 8700, 9300, 10000, 11000, 11000, 12000, 13000, 14000, 15000, 16000, 16000,
        17000, 18000, 20000, 21000, 22000, 23000, 24000, 26000, 27000, 28000, 30000, 31000,
        33000, 35000, 36000, 38000, 40000, 40775, 42125, 43450, 44750, 46025, 47275, 48500,
        49700, 50875, 52025, 53150, 54250, 55325, 56375, 57400, 58400, 59375, 60325, 61250,
        61500, 61750, 62000, 62250, 62500, 62750, 63000, 63250, 63500, 63750, 64000, 64250,
        64500, 64750, 65000, 65250, 65500, 65750, 66000, 66250, 66500, 66750, 67000, 67250,
        67500, 67750, 68000, 68250, 68500, 68750
    ];
    constructor(api, storage) {
        this.api = api;
        this.storage = storage;
    }

    read(key, fallback) {
        try { return JSON.parse(this.storage.get(key)) ?? fallback; } catch { return fallback; }
    }

    async run(settings, report, token, markChanged) {
        const reserve = Number(settings.reservePotions);
        if (!Number.isSafeInteger(reserve) || reserve < 0) throw new Error('SCRIPT_UPGRADE_INVALID_LIMIT');
        let heroes = await this.api.call('heroGetAll');
        if (token.stopped) return;
        const user = await this.api.call('userGetInfo');
        if (token.stopped) return;
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return;
        const teamLevel = Number(user?.level);
        if (!heroes || typeof heroes !== 'object' || !inventory || typeof inventory !== 'object' ||
            !Number.isSafeInteger(teamLevel) || teamLevel < 1) throw new Error('SCRIPT_API_ERROR');
        const saved = this.read('heroXp:order', []);
        const controls = this.read('heroXp:order:controls', {});
        const priority = Array.isArray(saved) ? saved.map(Number) : [];
        const byPower = Object.values(heroes).sort((a, b) => Number(b.power || 0) - Number(a.power || 0)).map(hero => Number(hero.id));
        const order = [...new Set([...priority, ...byPower])];
        const potions = [{ id: 12, xp: 7500 }, { id: 11, xp: 1500 }, { id: 10, xp: 300 }, { id: 9, xp: 50 }];
        const available = new Map(potions.map(({ id }) => [id, Math.max(0, Number(inventory.consumable?.[id] || 0) - reserve)]));
        if ([...available.values()].some(value => !Number.isSafeInteger(value))) throw new Error('SCRIPT_API_ERROR');
        let upgraded = 0, used = 0;
        for (const id of order) {
            if (token.stopped) return;
            let hero = heroes[id];
            if (!hero) continue;
            const limit = Number(controls?.[id]?.levelLimit || 0);
            if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('SCRIPT_UPGRADE_INVALID_LIMIT');
            const target = limit ? Math.min(limit, teamLevel) : teamLevel;
            let changed = false;
            while (!token.stopped && Number(hero.level) < target) {
                const level = Number(hero.level), xp = Number(hero.xp);
                if (!Number.isSafeInteger(level) || level < 1 || !Number.isFinite(xp) || xp < 0) throw new Error('SCRIPT_API_ERROR');
                const threshold = InterfaceHeroExperience.levelExperience.slice(0, level).reduce((sum, value) => sum + value, 0);
                const estimate = threshold - xp;
                if (!Number.isSafeInteger(estimate) || estimate <= 0 || level > InterfaceHeroExperience.levelExperience.length)
                    throw new Error('SCRIPT_API_ERROR');
                // Hypothesis: another action can change the inventory during a run.
                const currentInventory = await this.api.call('inventoryGet');
                if (token.stopped) return;
                if (!currentInventory || typeof currentInventory !== 'object') throw new Error('SCRIPT_API_ERROR');
                for (const { id: potionId } of potions) {
                    const count = Math.max(0, Number(currentInventory.consumable?.[potionId] || 0) - reserve);
                    if (!Number.isSafeInteger(count)) throw new Error('SCRIPT_API_ERROR');
                    available.set(potionId, count);
                }
                const choices = potions.filter(potion => available.get(potion.id) > 0);
                if (!choices.length) break;
                const potion = choices.find(item => item.xp <= estimate) ?? choices[choices.length - 1];
                const amount = Math.min(available.get(potion.id), Math.max(1, Math.ceil(estimate / potion.xp)));
                const result = await this.api.call('consumableUseHeroXp', { heroId: id, libId: potion.id, amount });
                if (!(Number(result?.heroXp?.[id]) > 0)) throw new Error('SCRIPT_API_ERROR');
                markChanged();
                available.set(potion.id, available.get(potion.id) - amount);
                used += amount;
                if (!changed) { changed = true; upgraded++; }
                report('SCRIPT_HERO_XP_UPGRADED', `${upgraded} / ${used}`);
                if (token.stopped) return;
                heroes = await this.api.call('heroGetAll');
                if (token.stopped) return;
                const updated = heroes?.[id];
                if (!updated || !Number.isFinite(Number(updated.xp)) || Number(updated.xp) <= xp) throw new Error('SCRIPT_API_ERROR');
                hero = updated;
            }
        }
        if (!used) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
}
