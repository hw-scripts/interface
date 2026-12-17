async parameters => {
    const { report, token, changed } = parameters;
    const AdventureScripts = await Loader.loadClass('InterfaceAdventureScripts');
    const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
    return new AdventureScripts({ api: gameApi, battleCalculator: new Calculator(theGame) }).adventure(true, parameters, report, token, changed);
}
