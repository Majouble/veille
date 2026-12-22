// Contrôle la réponse d'Albert et prépare l'écriture dans Grist. Toute erreur du service arrête le passage, pour ne pas la
// répéter sur chaque fiche ; une réponse inutilisable est notée pour cette fiche, et le passage continue.
const ctx = $('Une fiche à la fois').item.json;
const d = $('Préparer la demande').item.json;
const r = $input.item.json;
const { fiche, albert } = ctx;
const maintenant = Math.floor(Date.now() / 1000);
const demande = (champs) => ({ Type: 'Préqualification', Fiche: fiche.id, Modele: albert.modele, Version_consigne: albert.version,
  Contexte: d.contexte, Traitee_le: maintenant, ...champs });
if (r.error || d.erreur_texte) {
  const code = Number((r.error && (r.error.httpCode || r.error.status || r.error.statusCode)) || (/\b([45]\d\d)\b/.exec(r.error ? message(r.error) : '') || [])[1] || 0);
  // 400, 413 et 422 peuvent tenir au texte de cette fiche : notés sur elle, elle est écartée au troisième échec
  if (d.erreur_texte || ![400, 413, 422].includes(code)) {
    const erreur = d.erreur_texte ? 'Lecture de la table Textes impossible : ' + d.erreur_texte : 'Albert ne répond pas : ' + message(r.error);
    const deja = ctx.pannes.find((p) => p.erreur === erreur);
    return { json: { panne: true, fiche: fiche.id, erreur, actions: [deja ? ['UpdateRecord', 'Demandes_IA', deja.id, { Traitee_le: maintenant }]
      : ['AddRecord', 'Demandes_IA', null, demande({ Fiche: 0, Statut: 'Erreur', Erreur: erreur })]] } };
  }
}
let contenu = '';
let lu = null;
let erreur = r.error ? message(r.error) : '';
if (!erreur) {
  const choix = (r.choices || [])[0] || {};
  contenu = String((choix.message && choix.message.content) || '');
  try { lu = JSON.parse(contenu.slice(contenu.indexOf('{'), contenu.lastIndexOf('}') + 1)); } catch (e) { /* contrôlé dessous */ }
  if (!lu || typeof lu !== 'object') erreur = choix.finish_reason === 'length' ? 'Réponse coupée avant la fin' : 'Réponse illisible (JSON attendu)';
}
if (erreur) {
  const actions = [['AddRecord', 'Demandes_IA', null, demande({ Statut: 'Erreur', Erreur: couper(erreur, 500), Reponse: couper(contenu, 5000) })]];
  if (fiche.demandee) actions.push(['UpdateRecord', 'Fiches_veille', fiche.id, { IA_statut: '' }]);
  return { json: { panne: !!r.error, fiche: fiche.id, erreur, actions } };
}
// Rien hors des listes : un numéro inconnu est écarté
let axe = ctx.axes.some((a) => a.id === Number(lu.axe)) ? Number(lu.axe) : 0;
let tags = [...new Set((Array.isArray(lu.tags) ? lu.tags : []).map(Number))].filter((id) => ctx.tags.some((t) => t.id === id));
const interet = [1, 2, 3].includes(Number(lu.interet)) ? Number(lu.interet) : null;
// Ce qui manque aux listes est noté à part, sans rien créer : seulement si rien ne convient, si le document a été lu et s'il intéresse le service
const { absents } = ctx;
const trouver = (l, nom, libelle) => l.find((x) => cleLibelle(nom(x)) === cleLibelle(libelle));
const libelle = (t, max) => { const l = typeof t === 'string' ? t.replace(/[;\s]+/g, ' ').trim() : ''; return l.length > max ? '' : l; }; // trop long : ce n'est pas un libellé
const utile = d.base_ia !== 'Titre seul' && interet >= 2;
let theme = utile && !axe ? libelle(lu.theme_absent, 80) : '';
if (cleLibelle(theme)) {
  const connu = trouver(ctx.axes, (a) => a.nom, theme); // Albert a écrit le nom d'un axe au lieu de son numéro
  if (connu) axe = connu.id;
  theme = connu || trouver(absents.axesInactifs, (a) => a, theme) ? '' : trouver(absents.themes, (t) => t, theme) || theme;
} else theme = '';
let nouveaux = [];
if (utile && !tags.length) for (const t of (Array.isArray(lu.tags_absents) ? lu.tags_absents : []).map((x) => libelle(x, 40)).filter(cleLibelle)) {
  const connu = trouver(ctx.tags, (x) => x.libelle, t);
  const abandonne = trouver(absents.tagsAbandonnes, (x) => x.libelle, t);
  if (connu) tags.push(connu.id);
  else if (!abandonne) nouveaux.push(trouver(absents.tags, (x) => x, t) || t);
  else if (ctx.tags.some((x) => x.id === abandonne.remplace_par)) tags.push(abandonne.remplace_par);
}
tags = [...new Set(tags)].slice(0, 5);
nouveaux = tags.length ? [] : sansDoublon(nouveaux).slice(0, 2);
const synthese = d.base_ia === 'Titre seul' || typeof lu.synthese !== 'string' ? '' : couper(lu.synthese.trim(), 2000);
const champs = { IA_statut: 'Proposée', IA_base: d.base_ia, IA_resume: synthese, IA_axe: axe, IA_tags: ['L', ...tags], IA_score: interet,
  IA_tags_absents: nouveaux.join(' ; '), IA_theme_absent: theme };
if (axe && !fiche.axe_pressenti) champs.Axe_pressenti = axe; // source généraliste : la fiche arrive chez le référent de cet axe
return { json: { panne: false, fiche: fiche.id, erreur: '', base: d.base_ia, actions: [
  ['UpdateRecord', 'Fiches_veille', fiche.id, champs],
  ['AddRecord', 'Demandes_IA', null, demande({ Statut: 'Proposée', Reponse: couper(contenu, 5000) })],
] } };
