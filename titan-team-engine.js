// Read current player state alongside the game's static titan metadata.
class InterfaceTitanTeamEngine {
    constructor(totems, titans, library) {
        if (!totems?.spirits || typeof totems.spirits !== 'object' || !titans || typeof titans !== 'object' || !library?.titan)
            throw new TypeError('Titan spirits, titans and game library are required');
        this.totems = Object.entries(totems.spirits).map(([element, totem]) => ({ ...structuredClone(totem), element }));
        this.titans = Object.values(titans).filter(Boolean).map(unit => {
            const titan = structuredClone(unit.properties ?? unit);
            const metadata = library.titan[titan.id];
            return { ...titan, element: metadata?.element, roles: metadata?.roleExtended ?? [] };
        });
    }

    getDefenders(opponent = null) {
        if (opponent != null) throw new Error('Opponent-specific defense is not implemented');
        const limits = { water: 3, fire: 3, earth: 3, light: 2, dark: 2, distortion: 2 };
        const titans = this.titans.map(titan => ({ ...titan, id: Number(titan.id), power: Number(titan.power) }))
            .filter(titan => Number.isSafeInteger(titan.id) && titan.id > 0 && Number.isFinite(titan.power) && titan.power >= 0 && Object.hasOwn(limits, titan.element));
        if (titans.length !== this.titans.length || new Set(titans.map(titan => titan.id)).size !== titans.length)
            throw new TypeError('Titans require unique IDs, power and recognized elements');
        if (titans.length < 5) throw new RangeError('At least five titans are required');
        const totems = this.totems.filter(totem => Object.hasOwn(limits, totem.element) && Number(totem.level) > 0 && Number(totem.star) > 0)
            .sort((a, b) => Number(b.star) - Number(a.star) || Number(b.level) - Number(a.level));
        const strongest = totems.find(totem => titans.filter(titan => titan.element === totem.element).length >= limits[totem.element]);
        const sorted = [...titans].sort((a, b) => b.power - a.power || a.id - b.id);
        let best = null;
        const choose = (start, team) => {
            if (team.length === 5) {
                if (strongest && team.filter(titan => titan.element === strongest.element).length < limits[strongest.element]) return;
                const tank = Number(team.some(titan => Array.isArray(titan.roles) && titan.roles.includes('melee_tank')));
                const active = totems.filter(totem => team.filter(titan => titan.element === totem.element).length >= limits[totem.element]).length;
                const power = team.reduce((sum, titan) => sum + titan.power, 0);
                if (!best || tank > best.tank || tank === best.tank && (active > best.active || active === best.active && power > best.power))
                    best = { team: team.map(titan => titan.id), tank, active, power };
                return;
            }
            for (let index = start; index <= sorted.length - (5 - team.length); index++) choose(index + 1, [...team, sorted[index]]);
        };
        choose(0, []);
        return best.team;
    }

    async getAttackers(opponent, { api, calculator, token, maxTeams = 20, onCandidate = () => {} } = {}) {
        if (!opponent?.team || typeof opponent.team !== 'object' || !Object.keys(opponent.team).length ||
            !Number.isInteger(opponent.seed) || !api || typeof api.call !== 'function' ||
            !calculator || typeof calculator.calculate !== 'function' || !token ||
            !Number.isSafeInteger(maxTeams) || maxTeams < 1 || maxTeams > 100 || typeof onCandidate !== 'function')
            throw new TypeError('Opponent, API, calculator, stop token and valid team limit are required');
        const limits = { water: 3, fire: 3, earth: 3, light: 2, dark: 2, distortion: 2 };
        const titans = [...this.titans].sort((a, b) => Number(b.power) - Number(a.power) || Number(a.id) - Number(b.id));
        if (titans.length < 5 || titans.some(titan => !Number.isSafeInteger(Number(titan.id)) || Number(titan.id) <= 0 ||
            !Number.isFinite(Number(titan.power)) || !Object.hasOwn(limits, titan.element)) ||
            new Set(titans.map(titan => Number(titan.id))).size !== titans.length)
            throw new TypeError('Titans require unique IDs, power and recognized elements');
        let tested = 0, best = null;
        const choose = async (start, team) => {
            if (token.stopped || tested >= maxTeams) return;
            if (team.length < 5) {
                for (let index = start; index <= titans.length - (5 - team.length); index++) {
                    if (token.stopped || tested >= maxTeams) break;
                    await choose(index + 1, [...team, titans[index]]);
                }
                return;
            }
            const ids = team.map(titan => Number(titan.id));
            const spirits = this.totems.filter(spirit => Number(spirit.star) > 0 && Number(spirit.level) > 0 &&
                Object.hasOwn(limits, spirit.element) && team.filter(titan => titan.element === spirit.element).length >= limits[spirit.element])
                .sort((a, b) => Number(b.star) - Number(a.star) || Number(b.level) - Number(a.level));
            const args = { mechanic: 'titan_arena', defenceMaxUpgrade: false, defenceTeam: { units: ids },
                defenceFavor: {}, maxUpgrade: false, team: { units: ids }, favor: {}, defenceBuffs: {}, buffs: {}, parentId: 0, entryId: 0 };
            if (spirits.length) {
                const spirit = spirits[0], skills = {};
                for (const [key, field] of [['elemental', 'elementalSkill'], ['primal', 'primalSkill']]) {
                    const entries = Object.entries(spirit[field] ?? {});
                    if (entries.length > 1) throw new Error('Ambiguous titan spirit skill');
                    for (const [id] of entries) skills[key] = Number(id);
                }
                args.firstSpiritElement = spirit.element;
                args.firstSpiritSkills = skills;
                args.defenceFirstSpiritElement = spirit.element;
                args.defenceFirstSpiritSkills = skills;
            }
            const response = await api.call('demoBattles_startBattle', args);
            if (token.stopped) return;
            const attackers = response?.battle?.attackers;
            if (!attackers || ids.some(id => !attackers[id])) throw new Error('Incomplete training battle attackers');
            const calculated = await calculator.calculate({ attackers, defenders: [structuredClone(opponent.team)], seed: opponent.seed }, 'get_titanClanPvp');
            if (token.stopped) return;
            if (typeof calculated?.result?.win !== 'boolean' || !Array.isArray(calculated.progress)) throw new Error('Invalid calculated battle');
            tested++;
            const win = calculated.result.win, stars = Number(calculated.result.stars) || 0;
            onCandidate({ index: tested, limit: maxTeams, titans: [...ids], win, stars });
            if (!best || Number(win) > Number(best.win) || win === best.win && stars > best.stars)
                best = { titans: ids, win, stars, tested };
        };
        await choose(0, []);
        return best ? { ...best, tested, stopped: !!token.stopped } : null;
    }
}
