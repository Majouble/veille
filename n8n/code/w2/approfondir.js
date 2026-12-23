// Deuxième essai, sur ce que les premières réponses annoncent : les flux listés par une page « Flux RSS », et le plan le plus récent d'un index de plans.
const premieres = $('Analyser l\'accueil').all().map((i) => i.json);
const vues = new Set(premieres.map((c) => c.url));
const suite = [];
const ajouter = (c) => { if (c.url && !vues.has(c.url)) { vues.add(c.url); suite.push(c); } };
const reponses = $input.all().map((i, n) => ({ c: premieres[n], corps: !i.json.error && typeof i.json.body === 'string' ? i.json.body : '' }));
if (!reponses.some((r) => r.c && r.c.sorte !== 'plan' && estFlux(r.corps) && lireFlux(r.corps, r.c.url).length)) {
  for (const { c, corps } of reponses) {
    if (!c || !corps) continue;
    if (c.sorte === 'courant' && !estFlux(corps)) liensDeFlux(corps, c.url, 10).forEach((url) => ajouter({ sorte: 'liste', url }));
    if (c.sorte === 'plan') {
      const p = lirePlan(corps, c.url);
      if (p.estIndex && p.entrees.length) ajouter({ sorte: 'sous-plan', url: p.entrees.sort((a, b) => (b.date || 0) - (a.date || 0))[0].lien, index: c.url });
    }
  }
}
// la suite attend au moins une adresse
if (!suite.length) suite.push({ sorte: 'aucun', url: $('Une source à la fois').first().json.source.robots });
return suite.slice(0, 12).map((c) => ({ json: c }));
