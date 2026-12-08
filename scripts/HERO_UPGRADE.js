async parameters => {
    const { report, token, context } = parameters;
    return ((settings, report, token) => new InterfaceHeroUpgrade(gameApi).run(settings, report, token))(parameters, report, token, context);
}
