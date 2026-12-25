async parameters => {
    const { report, token, changed } = parameters;
    const AsgardScripts = await Loader.loadClass('InterfaceAsgardScripts');
    const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
    return new AsgardScripts({ api: gameApi, getUnitData, translate: key => theGame.classes.Translate?.translate(key), battleCalculator: new Calculator(theGame) })
        .asgardMinions(report, token, changed, parameters);
}
