async parameters => {
    const { report, token, context, changed } = parameters;
    return ((s, r, t) => new InterfaceAdventureScripts(this).adventure(true, s, r, t))(parameters, report, token, context);
}
