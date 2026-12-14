async parameters => {
    const { report, token, context, changed } = parameters;
    return ((s, r, t) => new InterfaceCampaignScripts(this).campaign(s, r, t))(parameters, report, token, context);
}
