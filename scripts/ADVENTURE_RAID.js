async ({ limit, report, token, changed }) => {
    const maximum = Number(limit ?? 0);
    if (!Number.isSafeInteger(maximum) || maximum < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
    const user = await gameApi.call('userGetInfo');
    if (token.stopped) return;
    const info = await gameApi.call('adventure_raidGetInfo');
    if (token.stopped) return;
    const amount = Number(user?.refillable?.find(item => Number(item.id) === 45)?.amount);
    if (!Number.isSafeInteger(amount) || amount < 0 || !info?.raid || typeof info.raid !== 'object' || Array.isArray(info.raid))
        throw new Error('SCRIPT_API_ERROR');
    let adventureId = null;
    for (const [id, available] of Object.entries(info.raid)) if (available) adventureId = id;
    if (!amount || !adventureId) return 'SCRIPT_NOTHING_TO_COLLECT';
    const count = maximum ? Math.min(maximum, amount) : amount;
    let completed = 0;
    while (completed < count && !token.stopped) {
        await gameApi.call('adventure_raid', { adventureId });
        changed();
        report('SCRIPT_ADVENTURE_RAID_DONE', ++completed);
    }
}
