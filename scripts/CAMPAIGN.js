async parameters => {
    const { report, token, changed } = parameters;
    const CampaignScripts = await Loader.loadClass('InterfaceCampaignScripts');
    const Calculator = await Loader.loadClass('InterfaceBattleCalculator');
    return new CampaignScripts({ api: gameApi, game: theGame, battleCalculator: new Calculator(theGame) }).campaign(parameters, report, token, changed);
}
