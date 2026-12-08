async parameters => {
    const { report, token, context } = parameters;
    return ((s, r, t) => this.atrium.collectSummonRewards(r, t))(parameters, report, token, context);
}
