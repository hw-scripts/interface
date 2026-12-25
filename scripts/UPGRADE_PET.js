async parameters => {
    const Upgrade = await Loader.loadClass('InterfacePetUpgrade');
    return new Upgrade(interfacePets, gameApi, gameAssets, theGame.lib, userStorage).run(parameters, parameters.report, parameters.token, parameters.changed);
}
