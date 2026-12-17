async parameters => {
    const { report, token, changed } = parameters;
    const HeroExperience = await Loader.loadClass('InterfaceHeroExperience');
    return new HeroExperience(gameApi, userStorage).run(parameters, report, token, changed);
}
