async parameters => {
    const { token, context, scripts } = parameters;
    const selected = new Set(Array.isArray(scripts) ? scripts : []);
    const hasChanges = nodes => nodes.some(node => {
        if (Array.isArray(node.children))
            return selected.has(`folder:${node.id}`) && hasChanges(node.children);
        return selected.has(`script:${node.scriptName}`) && changes.has(node.scriptName);
    });
    if (!hasChanges(context.restartNodes ?? [])) return 'SCRIPT_NOTHING_TO_COLLECT';
    if (token.stopped || !await confirmRestart(userStorage.settingsGet('rebootCountdown'), token)) return 'SCRIPT_RESTART_SKIPPED';
    location.reload();
}
