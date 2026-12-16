// Choisit le texte à ranger : la page lue, sinon le contenu fourni par la voie d'entrée, sinon l'extrait.
const ctx = $('Une fiche à la fois').item.json;
const f = ctx.fiche;
const cx = ctx.config.extraction;
const seuil = cx.seuil_caracteres;
const j = $input.item.json;
let page = null;
let raison = '';
if (typeof j.html === 'string') page = extrairePage(j.html, f.lien, seuil);
else if (typeof j.text === 'string' && !j.error) {
  const texte = j.text.replace(/[ \t ]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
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
  if ((f.contenu || '').length >= seuil) { texte = f.contenu; origine = origineVoie; }
  else if (f.extrait) { texte = f.extrait; origine = origineVoie; }
}
const suivi = ctx.config.dedoublonnage.parametres_suivi;
const canonique = page && page.canonique ? normaliserLien(page.canonique, suivi) : null;
return { json: {
  texte: couper(texte, cx.plafond_caracteres), origine, lu_le, payant: !!(page && page.payant),
  titre: page ? page.titre : '', date: page ? page.date : null, pdf: !!(page && page.pdf),
  canonique, filtre_canonique: JSON.stringify({ Lien: [canonique || '__aucun__'] }), raison,
} };
