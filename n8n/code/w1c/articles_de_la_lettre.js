// Met chaque article au format de l'élément collecté. Sans article relevé (Albert absent ou lettre d'un seul tenant), la lettre entière devient une fiche.
const ctx = $('Une lettre à la fois').first().json;
const { config, lettre, source } = ctx;
const { texte } = $('Préparer la lettre').first().json;
const { articles, erreur, trace, suivre } = $('Lire le découpage').first().json;
const suivi = config.dedoublonnage.parametres_suivi;
const vraies = new Map();
if (suivre) {
  const demandes = $('Liens à suivre').all();
  $input.all().forEach((r, i) => {
    const d = demandes[i] && demandes[i].json;
    const entetes = r.json.headers || {};
    const cible = d && absolu(entetes.location || entetes.Location || '', d.lien);
    // même site : simple étape du compteur de clics, ou redirection interne ; le lien de départ reste bon
    if (cible && (entetes.location || entetes.Location) && nomDuSite(cible) !== nomDuSite(d.lien)) vraies.set(d.rang, sansProtection(cible));
  });
}
const commun = { voie: 'Lettre', source: source.id, date: lettre.date, auteur: 'automate', recu_le: Math.floor(Date.now() / 1000) };
const elements = [];
const vus = new Set();
articles.forEach((a, rang) => {
  const lien = vraies.get(rang) || a.lien;
  if (!adressePublique(lien)) return;
  const lien_normalise = normaliserLien(lien, suivi);
  if (!lien_normalise || vus.has(lien_normalise)) return;
  vus.add(lien_normalise);
  elements.push({ ...commun, lien: sansSuivi(lien, suivi), lien_normalise, identifiant: couper(lien_normalise, 500), titre: a.titre, extrait: a.extrait, contenu: '', date: a.date || lettre.date });
});
if (!elements.length) {
  const corps = sansMarques(texte);
  elements.push({ ...commun, lien: '', lien_normalise: lettre.id, identifiant: lettre.id, titre: lettre.objet || 'Lettre de ' + source.nom,
    extrait: couper(corps, 2000), contenu: source.payante ? '' : couper(corps, config.extraction.plafond_caracteres) });
}
return [{ json: { elements, erreur: '', avertissement: erreur, trace } }];
