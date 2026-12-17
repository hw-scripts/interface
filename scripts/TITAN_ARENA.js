async parameters => {
    const { report, token, changed } = parameters;
    const TitanScripts = await Loader.loadClass('InterfaceTitanScripts');
    const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
    const engine = { api: gameApi, battleCalculator: new Calculator(theGame), mutationRevision: 0,
        changed() { this.mutationRevision++; changed(); } };
    return new TitanScripts(engine).titanArena(parameters, report, token);
}
