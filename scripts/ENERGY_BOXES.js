async parameters => {
    const { report, token, context, changed } = parameters;
    const EnergyBoxes = await Loader.loadClass('InterfaceEnergyBoxes');
    return new EnergyBoxes(gameApi).run(parameters, report, token, changed);
}
