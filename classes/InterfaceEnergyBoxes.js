class InterfaceEnergyBoxes {
    constructor(api) { this.api = api; }

    async run(settings, report, token, changed) {
        const limit = Number(settings.maxBoxes ?? 0);
        if (!Number.isSafeInteger(limit) || limit < 0) throw new Error('SCRIPT_RESOURCE_INVALID_LIMIT');
        const inventory = await this.api.call('inventoryGet');
        if (token.stopped) return;
        const available = Number(inventory?.consumable?.[148] ?? 0);
        if (!Number.isSafeInteger(available) || available < 0) throw new Error('SCRIPT_API_ERROR');
        const count = limit ? Math.min(limit, available) : available;
        const rewards = [];
        const rewardLogId = Symbol();
        const rewardLogKey = `SCRIPT_PLATINUM_REWARDS:${crypto.randomUUID()}`;
        while (rewards.length < count && !token.stopped) {
            const result = await this.api.call('consumableUseLootBox', { libId: 148, amount: 1 });
            changed();
            rewards.push(result);
            report('SCRIPT_PLATINUM_REWARDS', JSON.stringify(rewards), { logOnly: true, id: rewardLogId, pending: true, logKey: rewardLogKey });
            report('SCRIPT_RESOURCE_OPENED', rewards.length);
        }
        if (!rewards.length && !token.stopped) return 'SCRIPT_NOTHING_TO_COLLECT';
    }
}
