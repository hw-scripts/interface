async ({ limit, report, token, changed }) => {
    const max = Number(limit ?? 0);
    if (!Number.isSafeInteger(max) || max < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
    const inventory = await gameApi.call('inventoryGet');
    const available = Number(inventory?.consumable?.[17] ?? 0);
    if (!Number.isSafeInteger(available) || available < 0) throw new Error('SCRIPT_API_ERROR');
    const count = max ? Math.min(max, available) : available;
    let used = 0;
    while (used < count && !token.stopped) {
        await gameApi.call('consumableUseStamina', { libId: 17, amount: 1 });
        changed();
        report('SCRIPT_RESOURCE_OPENED', ++used);
    }
    if (!used && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
}
