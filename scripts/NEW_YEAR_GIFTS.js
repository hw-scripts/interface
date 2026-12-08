async parameters => {
    const { report, token, context } = parameters;
    return (() => 'SCRIPT_NOTHING_TO_COLLECT')(parameters, report, token, context);
}
