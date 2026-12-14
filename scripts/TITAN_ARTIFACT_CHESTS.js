async parameters => {
    const { report, token, context, changed } = parameters;
    async function openResources(kind, settings, report, token) {
        const limit = Number(settings.limit);
        if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        const definitions = {
            heroArtifact: { type: 'consumable', id: 45, rpc: 'artifactChestOpen', args: { free: true } },
            titanArtifact: { type: 'consumable', id: 55, rpc: 'titanArtifactChestOpen', args: { free: true } },
            titanSummon: { type: 'coin', id: 13, rpc: 'titanUseSummonCircle', args: { circleId: 1, paid: false } },
            petEgg: { type: 'consumable', id: 90, rpc: 'pet_chestOpen', args: { paid: false } },
            ascension: { type: 'refillable', id: 47, rpc: 'ascensionChest_open', args: { paid: false } }
        };
        const config = definitions[kind];
        if (!config) throw new Error('SCRIPT_API_ERROR');
        const state = await gameApi.call(config.type === 'refillable' ? 'userGetInfo' : 'inventoryGet');
        if (token.stopped) return;
        const raw = config.type === 'refillable'
            ? Object.values(state?.refillable ?? {}).find(item => Number(item?.id) === config.id)?.amount
            : state?.[config.type]?.[config.id];
        const available = Number(raw ?? 0);
        if (!Number.isSafeInteger(available) || available < 0) throw new Error('SCRIPT_API_ERROR');
        let remaining = limit ? Math.min(available, limit) : available;
        if (!remaining) return 'SCRIPT_NOTHING_TO_COLLECT';
        let opened = 0;
        while (remaining > 0) {
            if (token.stopped) return;
            const amount = remaining >= 100 ? 100 : remaining > 10 ? 10 : 1;
            try {
                await gameApi.call(config.rpc, { ...config.args, amount });
                changed();
            } catch (error) {
                if (kind === 'heroArtifact' && /(^|[:\\])NotEnough$/.test(String(error?.rpcErrorName ?? ''))) {
                    if (!opened) return 'SCRIPT_NOTHING_TO_COLLECT';
                    break;
                }
                throw error;
            }
            remaining -= amount;
            opened += amount;
            report('SCRIPT_RESOURCE_OPENED', opened);
        }
    }
    return ((s, r, t) => openResources('titanArtifact', s, r, t))(parameters, report, token, context);
}
