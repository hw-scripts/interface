async parameters => {
    if (parameters.token.stopped) return;
    throw new Error('SCRIPT_UPGRADE_NEEDS_QUEUE');
}
