async parameters => {
    const { report, token, context, changed } = parameters;
    return ((settings, report, token) => new InterfaceHeroExperience(gameApi, userStorage).run(settings, report, token))(parameters, report, token, context);
}
