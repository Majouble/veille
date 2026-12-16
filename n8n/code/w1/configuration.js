// Lit la table Config ; une clé absente ou illisible prend la valeur par défaut des spécifications.
const defauts = {
  traitements: { extraction: true, prequalification: false },
  reprise_jours: 7,
  extraction: { seuil_caracteres: 500, pages_pdf: 30, plafond_caracteres: 100000, pause_secondes: 2 },
  dedoublonnage: { proches_jours: 7, seuil_titres: 0.85, parametres_suivi: ['utm_', 'xtor', 'at_', 'fbclid', 'gclid'] },
  signalement: { pourquoi_max: 280, extrait_en_contenu: 2000 },
};
const reponse = $input.first().json;
const lignes = reponse.records || [];
const illisibles = [];
const lire = (cle) => {
  const l = lignes.find((r) => r.fields.Cle === 'veille.' + cle);
  if (!l) return undefined;
  try { return JSON.parse(l.fields.Valeur); } catch (e) { illisibles.push('veille.' + cle); return undefined; }
};
const objet = (cle) => Object.assign({}, defauts[cle], (typeof lire(cle) === 'object' && lire(cle)) || {});
const reprise = lire('reprise_jours');
const config = {
  traitements: objet('traitements'),
  reprise_jours: Number.isFinite(reprise) && reprise > 0 ? reprise : defauts.reprise_jours,
  extraction: objet('extraction'),
  dedoublonnage: objet('dedoublonnage'),
  signalement: objet('signalement'),
};
const avertissement = reponse.error ? 'Config illisible, valeurs par défaut : ' + message(reponse.error)
  : illisibles.length ? 'Clés illisibles, valeurs par défaut : ' + illisibles.join(', ') : '';
return [{ json: { ...$('Réglages').first().json, config, avertissement } }];
