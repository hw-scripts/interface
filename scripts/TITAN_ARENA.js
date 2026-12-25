async parameters => {
    const { changed } = parameters;
    const TitanArena = await Loader.loadClass('InterfaceTitanArena');
    const Rewards = await Loader.loadClass('InterfaceRewards');
    const rewards = new Rewards({ api: gameApi, changed,
        revision: method => memoryStorage.revisions.get(method) ?? 0 });
    rewards.settings = parameters;
    const engine = { rewards, api: gameApi, changed, calculator: async () => {
        const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
        return new Calculator(theGame);
    } };
    return new TitanArena(engine).run(parameters);
}
