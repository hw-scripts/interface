async parameters => {
    const { report, token, context, changed } = parameters;
    return (() => 'SCRIPT_NOTHING_TO_COLLECT')(parameters, report, token, context);
}
