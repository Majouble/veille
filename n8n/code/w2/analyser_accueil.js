// Lit robots.txt et la page d'accueil, puis dresse la liste des adresses à essayer.
const ctx = $('Une source à la fois').first().json;
const s = ctx.source;
const rob = $('Lire robots.txt').first().json;
const acc = $input.first().json;
const robots = !rob.error && typeof rob.body === 'string' ? rob.body : '';
const accueil = !acc.error && typeof acc.body === 'string' ? acc.body : '';
const erreurAccueil = acc.error ? message(acc.error) : '';
const chemin = (() => { try { return new Adresse(s.site).pathname || '/'; } catch (e) { return '/'; } })();
const interdit = !!robots && !robotsAutorise(robots, chemin, ctx.reglages.agent_http);
let candidats = [];
if (!interdit) {
  const declares = fluxDeclares(accueil, s.site);
  candidats = declares.length
    ? declares.map((url) => ({ sorte: 'declare', url }))
    : [...new Set([...liensDeFlux(accueil, s.site), ...CHEMINS_FLUX.map((p) => absolu(p, s.site))])].map((url) => ({ sorte: 'courant', url }));
  const plans = plansDeclares(robots, s.site);
  for (const url of plans.length ? plans : [absolu('/sitemap.xml', s.site)]) candidats.push({ sorte: 'plan', url });
}
if (!candidats.length) candidats.push({ sorte: 'aucun', url: s.robots }); // la suite attend au moins une adresse
candidats[0] = { ...candidats[0], accueil, erreurAccueil, interdit };
return candidats.map((c) => ({ json: c }));
