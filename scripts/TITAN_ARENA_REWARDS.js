async parameters => {
    const { report, token, context, changed } = parameters;
    return ((s, r, t) => new InterfaceTitanScripts(this).titanArenaRewards(r, t))(parameters, report, token, context);
}
