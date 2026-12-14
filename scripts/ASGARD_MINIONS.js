async parameters => {
    const { report, token, context, changed } = parameters;
    return ((s, r, t) => new InterfaceAsgardScripts(this).asgardMinions(r, t))(parameters, report, token, context);
}
