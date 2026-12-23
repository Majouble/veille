// Choisit le texte à ranger : la page lue, sinon le contenu fourni par la voie d'entrée, sinon l'extrait.
const ctx = $('Une fiche à la fois').item.json;
const f = ctx.fiche;
const cx = ctx.config.extraction;
const seuil = cx.seuil_caracteres;
const j = $input.item.json;
let page = null;
let raison = '';
const textePdf = (t) => t.replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
if (typeof j.html === 'string') {
  page = extrairePage(j.html, f.lien, seuil);
  const joint = textePdf(j.texte_joint || '');
  if (joint.length >= seuil) page = { ...page, texte: joint, payant: false, pdf: true }; // la page présentait un document : c'est lui qu'on garde
} else if (typeof j.text === 'string' && !j.error) {
  const texte = textePdf(j.text);
  page = { titre: couper((j.info && j.info.Title) || '', 300), date: null, canonique: null, texte, payant: false, pdf: true };
} else raison = j.raison || (j.error ? 'Lecture impossible : ' + message(j.error) : 'Lecture impossible');
const maintenant = Math.floor(Date.now() / 1000);
const origineVoie = f.voie === 'Lettre' ? 'Lettre' : ['Formulaire', 'Mail', 'Manuel'].includes(f.voie) ? 'Agent' : 'Flux';
let texte = '';
let origine = '';
let lu_le = null;
if (page && page.texte.length >= seuil) { texte = page.texte; origine = 'Page'; lu_le = maintenant; }
else {
  if (page && !raison) raison = page.payant ? 'Article payant' : 'Texte de la page trop court (' + page.texte.length + ' caractères)';
  if ((f.contenu || '').length >= seuil || (f.contenu && !f.lien)) { // sans lien (sujet d'une synthèse), rien d'autre à lire
    texte = f.contenu; origine = origineVoie; }
  else if (f.extrait && !(f.contenu_a_lire === 'À la main' && origineVoie === 'Flux')) { // « À la main » : le résumé du flux ne vaut rien
    texte = f.extrait; origine = origineVoie; }
}
const suivi = ctx.config.dedoublonnage.parametres_suivi;
const canonique = page && page.canonique ? normaliserLien(page.canonique, suivi) : null;
return { json: {
  texte: couper(texte, cx.plafond_caracteres), origine, lu_le, payant: !!(page && page.payant),
  titre: page ? page.titre : '', date: page ? page.date : null, pdf: !!(page && page.pdf),
  canonique, filtre_canonique: JSON.stringify({ Lien: [canonique || '__aucun__'] }), raison,
} };
