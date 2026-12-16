// Choisit le mode de collecte, dans l'ordre : flux déclaré, flux à une adresse courante, plan du site, motif de lien, sinon suivi à la main.
const ctx = $('Une source à la fois').first().json;
const s = ctx.source;
const candidats = $('Analyser l\'accueil').all().map((i) => i.json);
const reponses = $input.all().map((i) => i.json);
const info = candidats[0];
const maintenant = Math.floor(Date.now() / 1000);
const quand = dateLisible(maintenant);
const corps = (i) => (reponses[i] && !reponses[i].error && typeof reponses[i].body === 'string' ? reponses[i].body : '');
const titres = (l) => l.slice(0, 3).map((x) => '« ' + couper(x, 80) + ' »').join(' ; ');
let choix = null;
if (info.interdit) choix = { mode: 'Manuel', etat: `Lecture automatique interdite par le robots.txt du site (vérifié le ${quand}) : suivi à la main.` };
for (const sorte of ['declare', 'courant']) {
  if (choix) break;
  candidats.forEach((c, i) => {
    if (choix || c.sorte !== sorte) return;
    const articles = estFlux(corps(i)) ? lireFlux(corps(i), c.url) : [];
    if (articles.length) choix = { mode: 'Flux RSS', flux: c.url, nombre: articles.length, titres: articles.map((a) => a.titre) };
  });
}
if (!choix) candidats.forEach((c, i) => {
  if (choix || c.sorte !== 'plan') return;
  const p = lirePlan(corps(i), c.url);
  if (!p.entrees.length) return;
  const pages = p.entrees.sort((a, b) => (b.date || 0) - (a.date || 0));
  choix = { mode: 'Plan du site', flux: c.url, nombre: pages.length, index: p.estIndex, titres: pages.map((e) => e.titre || e.lien) };
});
if (!choix && info.accueil) {
  const m = devinerMotif(info.accueil, s.site);
  if (m) choix = { mode: 'Page web', flux: s.site, motif: m.motif, nombre: m.liens.length, titres: m.liens.map((l) => l.titre) };
}
const champs = { Verifie_le: maintenant, Redecouvrir: false };
if (choix && choix.etat) Object.assign(champs, { Mode_collecte: choix.mode, Flux: '', Motif_lien: '', Etat_flux: choix.etat });
else if (choix) {
  const quoi = choix.index ? `index de plans (${choix.nombre} plans)` : `${choix.nombre} article${choix.nombre > 1 ? 's' : ''}`;
  Object.assign(champs, {
    Mode_collecte: choix.mode, Flux: choix.flux, Motif_lien: choix.motif || '',
    Etat_flux: `${choix.mode} trouvé le ${quand} : ${choix.flux}${choix.motif ? ' (liens en ' + choix.motif + ')' : ''} — ${quoi}. Premiers titres : ${titres(choix.titres)}.`,
  });
} else if (info.erreurAccueil && !reponses.some((r) => !r.error)) {
  // site injoignable : on ne change pas le mode, nouvel essai dans six heures
  champs.Etat_flux = `Site injoignable le ${quand} (${couper(info.erreurAccueil, 120)}) : nouvel essai dans six heures.`;
} else {
  Object.assign(champs, { Mode_collecte: 'Manuel', Flux: '', Motif_lien: '',
    Etat_flux: `Aucun flux, plan du site ni liste d'articles exploitable (vérifié le ${quand}) : suivi à la main. Corrigez au besoin les réglages avancés puis cochez « Redécouvrir ».` });
}
return [{ json: { actions: [['UpdateRecord', 'Sources', s.id, champs]], source: s.nom, mode: champs.Mode_collecte || s.mode, etat: champs.Etat_flux } }];
