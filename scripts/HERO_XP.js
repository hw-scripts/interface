async parameters => {
    const { report, token, context } = parameters;
    return ((settings, report, token) => new InterfaceHeroExperience(gameApi, userStorage).run(settings, report, token))(parameters, report, token, context);
}
