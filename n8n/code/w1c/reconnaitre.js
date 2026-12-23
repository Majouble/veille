// Rapproche chaque mail reçu d'une source, par l'adresse de son expéditeur (Sources.Adresse_expediteur). Les autres mails sont ignorés.
// Les mails sont déjà marqués comme lus : si Grist ne répond pas, on s'arrête en erreur, et l'exécution peut être relancée dans n8n.
const base = $('Configuration').first().json;
const lignes = (nom) => {
  const r = $(nom).first().json;
  if (r.error) throw new Error('Grist ne répond pas (' + nom + ') : ' + message(r.error) + '. Relancez cette exécution pour ne pas perdre les mails reçus.');
  return r.records || [];
};
const consignes = (() => {
  const l = lignes('Lire la configuration').find((r) => r.fields.Cle === 'veille.consignes_albert');
  try { return (l && JSON.parse(l.fields.Valeur)) || {}; } catch (e) { return {}; }
})();
const albert = { actif: !!base.config.traitements.prequalification && !!consignes.modele, modele: String(consignes.modele || ''),
  version: String(consignes.version || '1'), consigne: String(consignes.lettres || ''), consigne_sujets: String(consignes.lettres_sujets || '') };
// « lettre@site.fr » ou « @site.fr » (tout le domaine), plusieurs adresses possibles
const attendues = lignes('Lire les sources').flatMap((s) => String(s.fields.Adresse_expediteur || '').toLowerCase().split(/[\s,;<>]+/).filter((a) => a.includes('@')).map((adresse) => ({ adresse, s })));
function trouver(adresse) {
  const domaine = adresse.split('@')[1] || '';
  return attendues.find((a) => a.adresse === adresse)
    || attendues.find((a) => a.adresse[0] === '@' && (domaine === a.adresse.slice(1) || domaine.endsWith('.' + a.adresse.slice(1))));
}
// Élément rangé par Outlook dans un dossier « Flux RSS » : pas d'expéditeur, l'objet est le titre et le corps finit par « Afficher l'article… ».
// La source est alors celle dont le site porte le lien. Tous les articles d'une même source sont traités ensemble, sans Albert.
const AFFICHER = /(afficher l['’]article|view article)[\s.…]*$/i;
function articleRss(m) {
  const { texte, liens } = lireLettre(m.html || m.textHtml || '', m.text || m.textPlain || '');
  const corps = sansMarques(texte);
  if (!AFFICHER.test(corps) || !liens.length) return null;
  const lien = liens.filter((l) => AFFICHER.test(l.intitule)).pop() || liens[liens.length - 1];
  return { lien: lien.lien, titre: couper(String(m.subject || '').replace(/\s+/g, ' ').trim(), 300), extrait: couper(corps.replace(AFFICHER, '').trim(), 2000), date: lireDate(m.date) || base.debut };
}
function sourceDuLien(lien) {
  const h = nomDuSite(lien);
  const l = lignes('Lire les sources').filter((s) => { const d = nomDuSite(s.fields.Site); return d && (h === d || h.endsWith('.' + d)); });
  return l.find((s) => s.fields.Active && s.fields.Mode_collecte === "Lettre d'information") || l.find((s) => s.fields.Active) || l[0];
}
const decrire = (s) => { const f = s.fields; return { id: s.id, mode: 'Lettre', nom: f.Nom || '', site: f.Site || '', payante: !!f.Payante, sujets: f.Contenu_a_lire === 'Sujets de la lettre', axes: Array.isArray(f.Axes) ? f.Axes.slice(1) : [], etat: f.Etat_flux || '' }; };
const parSource = new Map();
const sorties = $('Mails reçus').all().map(({ json: m }) => {
  const article = articleRss(m);
  if (article) {
    const s = sourceDuLien(article.lien);
    const raison = !s ? 'Article RSS : aucune source n\'a ce site (' + nomDuSite(article.lien) + ')' : !s.fields.Active ? 'Source désactivée : ' + (s.fields.Nom || '') : '';
    if (raison) return { json: { retenu: false, expediteur: '', objet: article.titre, raison } };
    if (!parSource.has(s.id)) parSource.set(s.id, { s, articles: [] });
    parSource.get(s.id).articles.push(article);
    return null;
  }
  // Le nœud IMAP rend « html, text » (format Resolved) ou « textHtml, textPlain » (format Simple)
  const entetes = Object.fromEntries(Object.entries({ ...m.metadata, ...m.headers }).map(([k, v]) => [k.toLowerCase(), String(v)]));
  const de = (m.from && m.from.value && m.from.value[0] && m.from.value[0].address) || (/[^\s<>"]+@[^\s<>"]+/.exec(String(m.from || '')) || [''])[0];
  const expediteur = String(de).toLowerCase();
  const objet = couper(String(m.subject || '').trim(), 300);
  const trouvee = trouver(expediteur);
  let raison = '';
  if (!trouvee) raison = 'Aucune source n\'a cette adresse dans Adresse_expediteur';
  else if (!trouvee.s.fields.Active) raison = 'Source désactivée : ' + (trouvee.s.fields.Nom || '');
  else if (/\bdmarc=fail\b/i.test(entetes['authentication-results'] || '')) raison = 'Expéditeur non authentifié (DMARC) : le mail peut être une imitation';
  if (raison) return { json: { retenu: false, expediteur, objet, raison } };
  const date = lireDate(m.date) || base.debut;
  return { json: { ...base, albert, retenu: true,
    source: decrire(trouvee.s),
    lettre: { id: 'mail:' + couper(String(m.messageId || entetes['message-id'] || expediteur + ' ' + date + ' ' + objet).replace(/^message-id:\s*/i, '').replace(/[<>]/g, '').trim(), 400),
      expediteur, objet, date, html: String(m.html || m.textHtml || ''), texte: String(m.text || m.textPlain || '') },
  } };
}).filter(Boolean);
for (const { s, articles } of parSource.values()) {
  sorties.push({ json: { ...base, albert, retenu: true, source: decrire(s), lettre: { id: 'rss:' + s.id, expediteur: '', objet: 'Flux RSS reçu par Outlook', date: base.debut, html: '', texte: '', articles } } });
}
return sorties;
