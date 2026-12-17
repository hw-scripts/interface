async parameters => {
    const { report, token, changed } = parameters;
    const levels = theGame.lib?.level?.pet;
    const potion = theGame.lib?.inventoryItem?.consumable?.[85];
    const xpPerPotion = Number(potion?.rewardAmount);
    if (!levels || potion?.rewardType !== 'petExperience' || !Number.isSafeInteger(xpPerPotion) || xpPerPotion <= 0)
        throw new Error('SCRIPT_LIBRARY_NOT_READY');
    const user = await gameApi.call('userGetInfo');
    const inventory = await gameApi.call('inventoryGet');
    const maxLevel = Number(user?.level);
    let remaining = Number(inventory?.consumable?.[85] ?? 0);
    if (!Number.isSafeInteger(maxLevel) || maxLevel < 1 || !Number.isSafeInteger(remaining) || remaining < 0)
        throw new Error('SCRIPT_API_ERROR');
    let done = 0;
    while (remaining > 0 && !token.stopped) {
        const pets = await getUnitData('pet');
        if (token.stopped) break;
        const candidates = Object.values(pets).filter(pet => Number.isFinite(Number(pet.power)) &&
            Number.isInteger(Number(pet.level)) && Number(pet.level) < maxLevel &&
            Number.isFinite(Number(pet.xp)) && Number.isFinite(Number(levels[Number(pet.level) + 1]?.exp)))
            .sort((a, b) => Number(a.power) - Number(b.power) || Number(a.id) - Number(b.id));
        const pet = candidates[0];
        if (!pet) break;
        const needed = Number(levels[Number(pet.level) + 1].exp) - Number(pet.xp);
        if (!Number.isSafeInteger(needed) || needed <= 0) throw new Error('SCRIPT_API_ERROR');
        const amount = Math.min(remaining, Math.ceil(needed / xpPerPotion));
        const result = await gameApi.call('consumableUsePetXp', { petId: pet.id, libId: 85, amount });
        changed();
        const gained = Number(result?.petXp?.[pet.id]);
        if (!Number.isFinite(gained) || gained <= 0) throw new Error('SCRIPT_API_ERROR');
        remaining -= amount;
        report('SCRIPT_COSMETIC_UPGRADED', ++done);
    }
    if (!done && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
}
