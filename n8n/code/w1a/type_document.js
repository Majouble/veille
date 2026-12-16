// Page web, PDF, ou échec de la lecture.
const it = $input.item;
const lien = $('Une fiche à la fois').item.json.fiche.lien;
if (it.json.error || !it.binary || !it.binary.data) {
  return { json: { type: 'echec', raison: it.json.error ? 'Lecture impossible : ' + message(it.json.error) : 'Réponse vide' } };
}
const ct = String((it.json.headers || {})['content-type'] || it.binary.data.mimeType || '').toLowerCase();
let type = 'echec';
if (ct.includes('pdf') || (/\.pdf(\?|$)/i.test(lien) && !ct.includes('html'))) type = 'pdf';
else if (!ct || /html|xml|text/.test(ct)) type = 'html';
return { json: { type, raison: type === 'echec' ? 'Type de document non lu : ' + ct : '' }, binary: it.binary };
