// Lit la vitrine selon le mode de collecte et met chaque article au format de l'élément collecté.
const ctx = $('Une source à la fois').item.json;
const r = $input.item.json;
let corps, erreur;
if ('corps' in r) { corps = r.corps; erreur = r.erreur; } // vitrine lue directement
else { erreur = r.error ? 'Sous-plan : ' + message(r.error) : ''; corps = erreur ? '' : String(r.body ?? ''); } // sous-plan
const s = ctx.source;
const cfg = ctx.config;
let bruts = [];
if (!erreur) {
  if (s.mode === 'Flux RSS') {
    bruts = lireFlux(corps, s.vitrine);
    if (!bruts.length && !/<(rss|feed|rdf:RDF)\b/i.test(corps)) erreur = "L'adresse ne renvoie pas un flux lisible";
  } else if (s.mode === 'Plan du site') {
    bruts = lirePlan(corps, s.vitrine).entrees
      .filter((e) => !/\.xml(\.gz)?(\?|$)/i.test(e.lien))
      .sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, 200)
      .map((e) => ({ ...e, guid: '', extrait: '', contenu: '' }));
  } else {
    bruts = lirePage(corps, s.vitrine, s.motif);
  }
}
const voie = { 'Flux RSS': 'Flux', 'Plan du site': 'Plan du site', 'Page web': 'Page web' }[s.mode];
const suivi = cfg.dedoublonnage.parametres_suivi;
const elements = [];
const vus = new Set();
for (const b of bruts) {
  const lien_normalise = normaliserLien(b.lien, suivi);
  if (!lien_normalise) continue;
  const identifiant = couper(String(b.guid || '').trim() || lien_normalise, 500);
  if (vus.has(identifiant) || vus.has(lien_normalise)) continue;
  vus.add(identifiant); vus.add(lien_normalise);
  elements.push({
    voie, source: s.id, lien: b.lien, lien_normalise, identifiant,
    titre: couper(b.titre, 300), date: b.date || null,
    extrait: couper(b.extrait, 2000), contenu: couper(b.contenu, cfg.extraction.plafond_caracteres),
    auteur: 'automate', recu_le: Math.floor(Date.now() / 1000),
  });
}
return { json: { elements, erreur } };
