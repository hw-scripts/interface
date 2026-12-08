async parameters => {
    const { report, token, context } = parameters;
    return ((s, r, t) => new InterfaceCampaignScripts(this).campaign(s, r, t))(parameters, report, token, context);
}
