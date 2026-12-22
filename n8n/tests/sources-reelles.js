// Essai sur de vraies sources (réseau, curl et pdftotext nécessaires) : passe leurs trois articles les plus récents dans le
// code des nœuds de W1 et W1a, et montre ce qu'Albert recevrait. À lancer avant d'ajouter une source ou de modifier la lecture.
// Usage, depuis ce dossier : node sources-reelles.js <adresse du flux>
//                       ou : node sources-reelles.js <adresse de la page> <motif des liens>
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { fonction } = require('./bac.js');
const lireWorkflow = (nom) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', nom + '.json')));
const W1 = lireWorkflow('W1_Collecte');
const W1A = lireWorkflow('W1a_Lecture_des_articles');
const code = (workflow, nom) => workflow.nodes.find((n) => n.name === nom).parameters.jsCode;
const AGENT = (/agent_http: *'([^']+)'/.exec(code(W1, 'Réglages')) || [])[1];
const CONFIG = {
  extraction: { seuil_caracteres: 500, pages_pdf: 30, plafond_caracteres: 100000, pause_secondes: 2 },
  dedoublonnage: { parametres_suivi: ['utm_source', 'utm_medium', 'utm_campaign', 'xtor'] },
};
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'sources-'));
let numero = 0;
function telecharger(adresse) {
  const fichier = path.join(dossier, String(numero++));
  const r = spawnSync('curl', ['-sLm', '25', '--compressed', '-A', AGENT, '-o', fichier, '-w', '%{http_code}|%{content_type}', adresse.replace(/^http:/, 'https:')]);
  const [statut, type] = r.stdout.toString().split('|');
  const octets = fs.existsSync(fichier) ? fs.readFileSync(fichier) : Buffer.alloc(0);
  const encodage = (/encoding=.(iso-8859-15?|windows-1252)/i.exec(octets.subarray(0, 200).toString('latin1')) || [])[1] || 'utf-8';
  return { statut: Number(statut), type: type || '', fichier, texte: () => new TextDecoder(encodage).decode(octets) };
}
const textePdf = (fichier) => spawnSync('pdftotext', ['-l', String(CONFIG.extraction.pages_pdf), fichier, '-'], { maxBuffer: 1e8 }).stdout.toString();
// exécute un nœud Code, avec les sorties des nœuds précédents
const executer = (workflow, sorties) => (nom, json) =>
  (sorties[nom] = fonction(['$', '$input'], code(workflow, nom))((n) => ({ item: { json: sorties[n] } }), { item: { json } }).json);

function lireArticle(element) {
  const sorties = { 'Une fiche à la fois': { fiche: { fiche_id: 1, ...element }, config: CONFIG, reglages: { agent_http: AGENT } } };
  const noeud = executer(W1A, sorties);
  const robots = telecharger(new URL('/robots.txt', element.lien).href);
  sorties['Lire robots.txt'] = robots.statut === 200 ? { body: robots.texte() } : { error: { message: 'HTTP ' + robots.statut } };
  const avis = noeud('Robots', sorties['Lire robots.txt']);
  if (!avis.autorise) return noeud('Extraire', avis);
  const page = telecharger(element.lien);
  if (page.statut !== 200) return noeud('Extraire', { raison: 'HTTP ' + page.statut });
  if (page.type.includes('pdf')) return noeud('Extraire', { text: textePdf(page.fichier) });
  const { pdf } = noeud('Chercher le PDF joint', { html: page.texte() });
  if (!pdf) return noeud('Extraire', { html: page.texte() });
  const document = telecharger(pdf);
  const lu = document.statut === 200 ? { text: textePdf(document.fichier) } : { error: { message: 'HTTP ' + document.statut } };
  return { ...noeud('Extraire', noeud('Rapprocher le PDF', lu)), joint: pdf };
}

const [adresse, motif] = process.argv.slice(2);
const vitrine = telecharger(adresse);
const source = { id: 1, mode: motif ? 'Page web' : 'Flux RSS', vitrine: adresse, motif };
const { elements, erreur } = executer(W1, { 'Une source à la fois': { source, config: CONFIG } })('Lire la vitrine',
  { corps: vitrine.texte(), erreur: vitrine.statut === 200 ? '' : 'HTTP ' + vitrine.statut });
console.log(`${adresse}\n${elements.length} articles, ${elements.filter((e) => e.extrait).length} avec un extrait ${erreur}`);
for (const e of elements.slice(0, 3)) {
  const lu = lireArticle(e);
  console.log(`\n- ${e.titre}\n  ${e.lien}\n  ${lu.origine || 'rien'}, ${lu.texte.length} caractères ${lu.joint ? '(PDF joint : ' + lu.joint + ')' : ''} ${lu.raison}`);
  console.log('  > ' + lu.texte.replace(/\s+/g, ' ').slice(0, 250));
}
fs.rmSync(dossier, { recursive: true });
