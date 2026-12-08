async parameters => {
    const { report, token, context } = parameters;
    return ((s, r, t, c) => this.atrium.collectCoins(r, t, c))(parameters, report, token, context);
}
