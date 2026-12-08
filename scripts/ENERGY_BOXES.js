async parameters => {
    const { report, token, context } = parameters;
    return ((s, r, t) => new InterfaceEnergyBoxes(gameApi).run(s, r, t))(parameters, report, token, context);
}
