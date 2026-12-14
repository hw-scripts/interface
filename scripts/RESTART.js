async parameters => {
    const { report, token, context, changed } = parameters;
    return (async (settings, report, token) => {
                    if (!this.restartPending) return 'SCRIPT_NOTHING_TO_COLLECT';
                    if (!token.stopped && !await this.confirmRestart(settings.rebootCountdown)) {
                        this.restartPending = false;
                        return 'SCRIPT_RESTART_SKIPPED';
                    }
                })(parameters, report, token, context);
}
