async parameters => {
    const { report, token, context } = parameters;
    return ((s, r, t) => new InterfaceAsgardScripts(this).asgardMinions(r, t))(parameters, report, token, context);
}
