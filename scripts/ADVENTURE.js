async parameters => {
    const { report, token, context, changed } = parameters;
    return ((s, r, t) => new InterfaceAdventureScripts(this).adventure(false, s, r, t))(parameters, report, token, context);
}
