async parameters => {
    const Rewards = await Loader.loadClass('InterfaceRewards');
    return new Rewards({ api: gameApi, game: theGame, storage: userStorage, bridge,
        revision: method => memoryStorage.revisions.get(method) ?? 0, changed: parameters.changed })
        .run(parameters);
}
