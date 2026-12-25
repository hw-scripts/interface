async parameters => {
    if (parameters.token.stopped) return;
    const [Upgrade, Experience, CampaignScripts] = await Promise.all([
        Loader.loadClass('InterfaceHeroUpgrade'),
        Loader.loadClass('InterfaceHeroExperience'),
        Loader.loadClass('InterfaceCampaignScripts')
    ]);
    const campaign = new CampaignScripts({ api: gameApi, game: theGame });
    return new Upgrade(interfaceHeroes, gameApi, gameAssets, theGame.lib, userStorage)
        .run(parameters, parameters.report, parameters.token, parameters.changed, {
            campaign, Experience, getUnitData, skillPrice: MemoryStorage.skillPrice, translate: key => theGame.classes.Translate?.translate(key),
            syncSkillPoints: points => theGame.syncSkillPoints(points)
        });
}
