async parameters => {
    const { report, token, context, changed } = parameters;
    return ((s, r, t) => this.atrium.summon(r, t))(parameters, report, token, context);
}
