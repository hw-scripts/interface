async parameters => {
    const { report, token, context, changed } = parameters;
    return ((s, r, t) => new InterfaceEnergyBoxes(gameApi).run(s, r, t))(parameters, report, token, context);
}
