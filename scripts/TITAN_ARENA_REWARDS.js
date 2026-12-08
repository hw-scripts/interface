async parameters => {
    const { report, token, context } = parameters;
    return ((s, r, t) => new InterfaceTitanScripts(this).titanArenaRewards(r, t))(parameters, report, token, context);
}
