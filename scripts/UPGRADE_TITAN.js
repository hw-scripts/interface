async parameters => {
    const Upgrade = await Loader.loadClass('InterfaceTitanUpgrade');
    return await new Upgrade(interfaceTitans, gameApi, gameAssets, theGame.lib, userStorage)
        .run(parameters, parameters.report, parameters.token, parameters.changed);
}
