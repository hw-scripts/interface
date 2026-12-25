async parameters => {
    const { report, token, changed } = parameters;
    const Rewards = await Loader.loadClass('InterfaceRewards');
    const rewards = new Rewards({ api: gameApi, game: theGame, changed });
    const Dungeon = await Loader.loadClass('InterfaceDungeon');
    const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
    return new Dungeon(gameApi, new Calculator(theGame), (report, token) => rewards.collectDungeonCards(report, token), changed)
        .run(parameters, report, token);
}
