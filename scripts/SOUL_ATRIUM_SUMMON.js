async parameters => {
    const { report, token, changed } = parameters;
    const inventory = await gameApi.call('inventoryGet');
    if (token.stopped) return;
    if (!inventory || typeof inventory !== 'object') throw new Error('SCRIPT_API_ERROR');
    let remaining = Number(inventory.coin?.[38] ?? 0);
    if (!Number.isSafeInteger(remaining) || remaining < 0) throw new Error('SCRIPT_API_ERROR');
    if (!remaining) return 'SCRIPT_NOTHING_TO_COLLECT';
    let opened = 0;
    while (remaining > 0 && !token.stopped) {
        const amount = remaining >= 10 ? 10 : 1;
        const result = await gameApi.call('gacha_open', { ident: 'heroGacha', free: true, pack: amount === 10 });
        if (!result?.rewards || typeof result.rewards !== 'object') throw new Error('SCRIPT_API_ERROR');
        changed();
        remaining -= amount;
        opened += amount;
        report('SCRIPT_RESOURCE_OPENED', opened);
    }
}
