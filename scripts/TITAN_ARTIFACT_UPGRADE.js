async parameters => {
    const { report, token, context, changed } = parameters;
    function upgradeCost(cost, inventory, user) {
        if (!cost || typeof cost !== 'object' || Array.isArray(cost) || !Object.keys(cost).length) return null;
        const entries = [];
        for (const [type, value] of Object.entries(cost)) {
            if (/^(gold|starmoney|emeralds?)$/i.test(type)) return null;
            if (value && typeof value === 'object' && !Array.isArray(value)) {
                if (!Object.keys(value).length) return null;
                for (const [id, amount] of Object.entries(value)) {
                    const required = Number(amount), available = Number(inventory?.[type]?.[id]);
                    if (!Number.isFinite(required) || required < 0 || !Number.isFinite(available) || available < required) return null;
                    entries.push({ owner: inventory, type, id, amount: required });
                }
            } else {
                const required = Number(value), available = Number(user?.[type]);
                if (!Number.isFinite(required) || required < 0 || !Number.isFinite(available) || available < required) return null;
                entries.push({ owner: user, type, id: null, amount: required });
            }
        }
        return entries;
    }
    async function upgradeCosmetics(kind, settings, report, token) {
        const titan = kind === 'titanArtifact', skin = kind === 'heroSkin';
        const library = theGame.lib;
        const unitDefinitions = titan ? library?.titan : library?.hero;
        const definitions = skin ? library?.skin : titan ? library?.titanArtifact : library?.artifact;
        if (!unitDefinitions || !definitions) throw new Error('SCRIPT_LIBRARY_NOT_READY');
        const units = await getUnitData(titan ? 'titan' : 'hero');
        if (token.stopped) return;
        const inventory = await gameApi.call('inventoryGet');
        if (token.stopped) return;
        const user = await gameApi.call('userGetInfo');
        if (token.stopped) return;
        if (!units || !inventory || !user) throw new Error('SCRIPT_UPGRADE_NO_DATA');
        const ranked = Object.values(units).filter(unit => unit && Number(unit.id) > 0 &&
            (titan || Number(unit.id) < 6000) && unit.power != null && Number.isFinite(Number(unit.power)))
            .sort((a, b) => Number(b.power) - Number(a.power) || Number(a.id) - Number(b.id));
        const selected = titan ? ranked : ranked.slice(0, 15);
        let done = 0;
        while (!token.stopped) {
            let best = null;
            for (const unit of selected) {
                if (!titan && Number(unit.level) < 20) continue;
                for (const [slot, data] of Object.entries((skin ? unit.skins : unit.artifacts) ?? {})) {
                    const level = Number(skin ? data : data?.level);
                    if (!Number.isInteger(level) || level < 0 || level >= (skin ? 60 : titan ? 120 : 100) || best && level >= best.level) continue;
                    if (titan && Number(data?.star) === 0) {
                        const artifactId = unitDefinitions?.[unit.id]?.artifacts?.[slot];
                        const artifact = definitions?.id?.[artifactId];
                        const required = Number(definitions?.type?.[artifact?.type]?.evolution?.[1]?.costFragmentsAmount);
                        const cost = upgradeCost({ fragmentTitanArtifact: { [artifactId]: required } }, inventory, user);
                        if (artifact && Number.isSafeInteger(required) && required > 0 && cost)
                            best = { unit, slot, level, cost, evolve: true };
                        continue;
                    }
                    if (!skin && !data?.star) continue;
                    const definition = skin ? definitions?.[slot]?.statData?.levels?.[level + 1]
                        : definitions?.type?.[definitions?.id?.[unitDefinitions?.[unit.id]?.artifacts?.[slot]]?.type]?.levels?.[level + 1];
                    const cost = upgradeCost(definition?.cost, inventory, user);
                    if (cost) best = { unit, slot, level, cost };
                }
                if (best) break;
            }
            if (!best) break;
            const args = titan ? { titanId: best.unit.id, slotId: best.slot }
                : skin ? { heroId: best.unit.id, skinId: best.slot } : { heroId: best.unit.id, slotId: best.slot };
            await gameApi.call(best.evolve ? 'titanArtifactEvolve' : titan ? 'titanArtifactLevelUp' : skin ? 'heroSkinUpgrade' : 'heroArtifactLevelUp', args);
            changed();
            for (const cost of best.cost) {
                if (cost.id === null) cost.owner[cost.type] -= cost.amount;
                else cost.owner[cost.type][cost.id] -= cost.amount;
            }
            if (best.evolve) best.unit.artifacts[best.slot].star = 1;
            else if (skin) best.unit.skins[best.slot] = best.level + 1;
            else best.unit.artifacts[best.slot].level = best.level + 1;
            report('SCRIPT_COSMETIC_UPGRADED', ++done);
        }
        if (!done && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
    return ((s, r, t) => upgradeCosmetics('titanArtifact', s, r, t))(parameters, report, token, context);
}
