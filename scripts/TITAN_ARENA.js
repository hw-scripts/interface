async parameters => {
    const { report, token, context, changed } = parameters;
    return ((s, r, t) => new InterfaceTitanScripts(this).titanArena(s, r, t))(parameters, report, token, context);
}
