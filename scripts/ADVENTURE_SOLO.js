async parameters => {
    const { report, token, context } = parameters;
    return ((s, r, t) => new InterfaceAdventureScripts(this).adventure(true, s, r, t))(parameters, report, token, context);
}
