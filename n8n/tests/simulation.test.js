const fs = require('fs');
const { fonction, reponseTexte } = require('./bac.js');
const W1 = JSON.parse(fs.readFileSync('../W1_Collecte.json'));
const W1A = JSON.parse(fs.readFileSync('../W1a_Lecture_des_articles.json'));
const noeud = (wf, nom) => wf.nodes.find((n) => n.name === nom);
const sorties = {};
function run(wf, nom, entree) {
  const n = noeud(wf, nom); const chaque = n.parameters.mode === 'runOnceForEachItem';
  const $ = (x) => { const its = sorties[x]; if (!its) throw new Error('Pas de sortie pour ' + x);
    return { first: () => its[0], all: () => its, get item() { return its[ctxIndex] || its[0]; } }; };
  let ctxIndex = 0;
  const f = fonction(['$', '$input'], n.parameters.jsCode);
  let res;
  if (chaque) { res = entree.map((it, i) => { ctxIndex = i; return f($, { item: it }); }); }
  else res = f($, { first: () => entree[0], all: () => entree });
  sorties[nom] = res; return res;
}
let ok = 0, ko = 0; const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : ko++; if (!s) console.log('ÉCHEC', m, '\n  obtenu', JSON.stringify(a), '\n  attendu', JSON.stringify(b)); };
const now = Math.floor(Date.now() / 1000);
// --- branche planifiée
run(W1, 'Réglages', [{ json: { timestamp: 'x' } }]);
eq(sorties['Réglages'][0].json.signalements, null, 'pas de signalement');
run(W1, 'Configuration', [{ json: { records: [
  { id: 1, fields: { Cle: 'veille.reprise_jours', Valeur: '7' } },
  { id: 2, fields: { Cle: 'veille.extraction', Valeur: '{"pages_pdf": 20}' } },
  { id: 3, fields: { Cle: 'veille.dedoublonnage', Valeur: '{oups' } }] } }]);
const cfg = sorties['Configuration'][0].json;
eq([cfg.config.extraction.pages_pdf, cfg.config.extraction.seuil_caracteres, cfg.config.dedoublonnage.seuil_titres], [20, 500, 0.85], 'config fusionnée');
eq(cfg.avertissement, 'Clés illisibles, valeurs par défaut : veille.dedoublonnage', 'avertissement');
sorties['Lire les sources'] = [{ json: { records: [
  { id: 10, fields: { Nom: 'Flux A', Site: 'https://a.fr', Flux: 'https://a.fr/feed', Mode_collecte: 'Flux RSS', Rythme: 'Toutes les 2 heures', Active: true, Axes: ['L', 4], Derniere_collecte: now - 3 * 3600, Etat_flux: 'Erreur au relevé du …' } },
  { id: 11, fields: { Nom: 'Récent', Site: 'https://b.fr', Flux: 'https://b.fr/feed', Mode_collecte: 'Flux RSS', Rythme: 'Quotidien', Active: true, Derniere_collecte: now - 3600 } },
  { id: 12, fields: { Nom: 'Manuel', Site: 'https://c.fr', Mode_collecte: 'Manuel', Active: true } },
  { id: 13, fields: { Nom: 'Plan', Site: 'https://d.fr', Mode_collecte: 'Plan du site', Active: true, Rythme: 'Quotidien' } },
  { id: 14, fields: { Nom: 'Pas découverte', Site: 'https://e.fr', Mode_collecte: '', Active: true } }] } }];
sorties['Lire les fiches récentes'] = [{ json: { records: [
  { id: 500, fields: { Titre: 'Crues : les écoles de la Somme fermées jeudi', Collecte_le: now - 86400, Lien: 'https://x.fr/1', Origine_texte: 'Page', Voie_entree: 'Flux' } },
  { id: 501, fields: { Titre: 'Vieille', Collecte_le: now - 2 * 3600, Lien: 'https://x.fr/2', Origine_texte: 'Flux', Voie_entree: 'Flux', Statut: 'À qualifier', Extrait: 'ex' } }] } }];
const dues = run(W1, 'Contexte', []);
eq(dues.map((d) => [d.json.source.id, d.json.source.vitrine]), [[10, 'https://a.fr/feed'], [13, 'https://d.fr/sitemap.xml']], 'sources dues');
const rel = run(W1, 'Relectures', sorties['Lire les fiches récentes']);
eq(rel[0].json.fiches.map((f) => f.fiche_id), [501], 'relectures');
// une itération sur la source 10
sorties['Une source à la fois'] = [dues[0]];
const rss = `<rss><channel><item><title>Crues : les écoles de la Somme fermées ce jeudi</title><link>https://a.fr/actu/1?utm_source=rss</link><guid>a-1</guid><pubDate>${new Date((now - 3600) * 1000).toUTCString()}</pubDate><description>Résumé 1</description></item>
<item><title>Article déjà connu</title><link>https://a.fr/actu/2</link><guid>a-2</guid><pubDate>${new Date((now - 7200) * 1000).toUTCString()}</pubDate></item>
<item><title>Vieil article jamais vu</title><link>https://a.fr/actu/3</link><pubDate>${new Date((now - 20 * 86400) * 1000).toUTCString()}</pubDate></item>
<item><title>Rapport sans date</title><link>https://a.fr/doc/rapport.pdf</link></item></channel></rss>`;
run(W1, "Plan d'index ?", [reponseTexte(W1, 'Relever la vitrine', rss)]);
const v = run(W1, 'Lire la vitrine', sorties["Plan d'index ?"]);
eq(v[0].json.elements.map((e) => e.identifiant), ['a-1', 'a-2', 'https://a.fr/actu/3', 'https://a.fr/doc/rapport.pdf'], 'éléments');
const req = run(W1, 'Préparer la recherche', v);
eq(req.map((r) => r.json.sorte), ['source', 'identifiant', 'lien'], 'requêtes');
const t = run(W1, 'Trier', [{ json: { records: [{ id: 1, fields: { Identifiant: 'x' } }] } }, { json: { records: [{ id: 2, fields: { Identifiant: 'a-2', Lien: 'https://a.fr/actu/2' } }] } }, { json: { records: [] } }]);
const act = t[0].json.actions;
eq(act.map((a) => a[0] + ' ' + a[1]), ['BulkAddRecord Liens_vus', 'BulkAddRecord Fiches_veille', 'AddRecord Journal_collecte', 'UpdateRecord Sources'], 'actions');
eq(act[0][3].Suite, ['Fiche créée', 'Trop ancien', 'Fiche créée'], 'suites');
eq(act[1][3].Titre, ['Crues : les écoles de la Somme fermées ce jeudi', 'Rapport sans date'], 'titres fiches');
eq([act[1][3].Proche_de, act[1][3].Axe_pressenti, act[1][3].Type_media, act[1][3].Voie_entree[0]], [[500, 0], [4, 4], ['Article', 'Rapport'], 'Flux'], 'proche, axe, type');
eq([act[2][3].Nb_lus, act[2][3].Nb_nouveaux, act[2][3].Nb_doublons, act[2][3].Vitrine_saturee, act[2][3].Erreur], [4, 3, 1, false, ''], 'journal');
eq(/^Relevé correctement/.test(act[3][3].Etat_flux), true, 'état rétabli');
const fc = run(W1, 'Fiches créées', [{ json: { retValues: [[71, 72, 73], [901, 902], 33] } }]);
eq(fc[0].json.actions2, [['BulkUpdateRecord', 'Liens_vus', [71, 73], { Fiche: [901, 902] }]], 'rattachement');
const pl = run(W1, 'Préparer la lecture', []);
eq([pl[0].json.lire, pl[0].json.fiches.map((f) => f.fiche_id)], [true, [901, 902]], 'lecture');
// source dont le résumé est dans dc:description (Vie publique) : lu, et reporté sur les fiches déjà créées sans extrait
const recentesAvant = sorties['Lire les fiches récentes'];
sorties['Lire les fiches récentes'] = [{ json: { records: [[600, {}], [601, { Extrait: 'déjà là' }], [602, { Statut: 'Retenu' }], [603, { Source: 99 }]]
  .map(([id, f]) => ({ id, fields: { Titre: 'T' + id, Lien: 'https://www.a.fr/loi/' + id + '?utm_source=rss', Source: 10, Statut: 'À qualifier', Collecte_le: now, ...f } })) } }];
run(W1, "Plan d'index ?", [reponseTexte(W1, 'Relever la vitrine', '<rss><channel>' + [600, 601, 602, 603].map((n) => `<item><title>T${n}</title><link>https://www.a.fr/loi/${n}</link><guid>g${n}</guid><dc:date><time>x</time></dc:date><dc:description>Résumé de l'article&amp;nbsp;${n}</dc:description></item>`).join('') + '</channel></rss>')]);
const vp = run(W1, 'Lire la vitrine', sorties["Plan d'index ?"]);
eq(vp[0].json.elements[0].extrait, "Résumé de l'article 600", 'dc:description lue');
run(W1, 'Préparer la recherche', vp);
const tp = run(W1, 'Trier', [{ json: { records: [{ id: 1, fields: {} }] } }, { json: { records: [600, 601, 602, 603].map((n) => ({ id: n, fields: { Identifiant: 'g' + n } })) } }, { json: { records: [] } }]);
eq(tp[0].json.actions.filter((a) => a[1] === 'Fiches_veille'), [['UpdateRecord', 'Fiches_veille', 600, { Extrait: "Résumé de l'article 600" }]], 'extrait reporté sur la seule fiche à qualifier qui n\'en a pas');
sorties['Lire les fiches récentes'] = recentesAvant;
run(W1, "Plan d'index ?", [reponseTexte(W1, 'Relever la vitrine', rss)]);
run(W1, 'Préparer la recherche', run(W1, 'Lire la vitrine', sorties["Plan d'index ?"]));
// premier passage : aucune ligne pour la source
const t2 = run(W1, 'Trier', [{ json: { records: [] } }, { json: { records: [] } }, { json: { records: [] } }]);
eq(t2[0].json.actions[0][3].Suite, ['Fiche créée', 'Fiche créée', 'Reprise initiale', 'Reprise initiale'], 'premier passage');
// erreur de vitrine
run(W1, "Plan d'index ?", [{ json: { error: { message: '404 Not Found' } } }]);
run(W1, 'Lire la vitrine', sorties["Plan d'index ?"]); run(W1, 'Préparer la recherche', []);
const t3 = run(W1, 'Trier', [{ json: { records: [{ id: 1, fields: {} }] } }]);
eq(t3[0].json.actions.map((a) => a[1]), ['Journal_collecte', 'Sources'], 'erreur : journal et état');
eq(t3[0].json.actions[0][3].Erreur, '404 Not Found', 'message erreur');
const fc2 = run(W1, 'Fiches créées', [{ json: { error: { message: 'Forbidden' } } }]);
eq(fc2[0].json.actions2[0][3].Erreur, 'Écriture dans Grist impossible : Forbidden', 'écriture refusée');
// --- signalements
sorties['Configuration'][0].json.signalements = [
  { id: 300, Source: 10, Lien: 'https://www.ex.fr/a?utm_source=x', Titre: '', Extrait: 'x'.repeat(2500), Voie_entree: 'Formulaire', A_traiter: true },
  { id: 301, Lien: 'https://ex.fr/b', Titre: 'B', A_traiter: true },
  { id: 302, Lien: 'https://ex.fr/c', A_traiter: true },
  { id: 303, Lien: '', A_traiter: true },
  { id: 304, Lien: 'https://ex.fr/d', A_traiter: true }];
const sr = run(W1, 'Signalements reçus', []);
eq(sr[0].json.fiches[0].contenu.length, 2500, 'extrait long devient contenu');
const ts = run(W1, 'Trier les signalements', [{ json: { records: [{ id: 1, fields: { Fiche: 302, Lien: 'https://ex.fr/c' } }] } },
  { json: { records: [{ id: 2, fields: { Fiche: 999, Lien: 'https://ex.fr/b' } }, { id: 3, fields: { Fiche: 0, Lien: 'https://ex.fr/d' } }] } }]);
eq(ts[0].json.actions, [['AddRecord', 'Liens_vus', null, { Identifiant: 'https://ex.fr/a', Lien: 'https://ex.fr/a', Source: 0, Vu_le: ts[0].json.actions[0][3].Vu_le, Suite: 'Fiche créée', Fiche: 300 }],
  ['UpdateRecord', 'Fiches_veille', 301, { Canonique_de: 999, A_traiter: false }], ['UpdateRecord', 'Fiches_veille', 303, { A_traiter: false }],
  ['UpdateRecord', 'Liens_vus', 3, { Fiche: 304, Suite: 'Fiche créée' }]], 'actions signalements');
eq(ts[0].json.lecture.map((f) => f.fiche_id), [300, 302, 304], 'lecture signalements');
// --- W1a
sorties['Appel depuis W1'] = [{ json: { fiches: [{ fiche_id: 901, lien: 'https://a.fr/actu/1?utm_source=rss', titre: 'Sans titre (a.fr)', extrait: 'Résumé 1', voie: 'Flux', source: 10, date_publication: null, type_media: 'Article', contenu: '' }], config: cfg.config, reglages: cfg.reglages } }];
const fl = run(W1A, 'Fiches à lire', [{ json: { records: [{ id: 10, fields: { Contenu_a_lire: '' } }] } }]);
eq(fl[0].json.fiche.robots, 'https://a.fr/robots.txt', 'robots.txt');
sorties['Une fiche à la fois'] = fl;
eq(run(W1A, 'Robots', [reponseTexte(W1A, 'Lire robots.txt', 'User-agent: *\nDisallow: /actu/')])[0].json.autorise, false, 'robots interdit');
eq(run(W1A, 'Robots', [{ json: { error: { message: '404' } } }])[0].json.autorise, true, 'robots absent');
sorties['Une fiche à la fois'] = [{ json: { ...fl[0].json, fiche: { ...fl[0].json.fiche, voie: 'Formulaire' } } }];
eq(run(W1A, 'Robots', [reponseTexte(W1A, 'Lire robots.txt', 'User-agent: *\nDisallow: /')])[0].json.autorise, true, 'ajouté par une personne : lu malgré robots.txt');
sorties['Une fiche à la fois'] = fl;
eq(run(W1A, 'Type de document', [{ json: { headers: { 'content-type': 'text/html; charset=utf-8' }, statusCode: 200 }, binary: { data: { mimeType: 'text/html' } } }])[0].json.type, 'html', 'type html');
eq(run(W1A, 'Type de document', [{ json: { error: { message: 'timeout' } } }])[0].json.type, 'echec', 'type échec');
const html = `<html><head><title>Vrai titre</title><link rel="canonical" href="https://www.a.fr/actu/canon"><meta property="article:published_time" content="2026-12-15T10:00:00Z"></head><body><article><p>${'Mot '.repeat(200)}</p></article></body></html>`;
const ex = run(W1A, 'Extraire', [{ json: { html } }]);
eq([ex[0].json.origine, ex[0].json.titre, ex[0].json.canonique, !!ex[0].json.lu_le], ['Page', 'Vrai titre', 'https://a.fr/actu/canon', true], 'extraction page');
// page qui ne fait que présenter un rapport : son PDF est lu, la synthèse de préférence, jamais la réponse ni le pied de page
sorties['Lire robots.txt'] = [{ json: { body: 'User-agent: *\nDisallow: /prive/' } }];
const presente = (liens) => `<html><head><title>Rapport sur les outre-mer</title></head><body><main><p>Publié le 22 décembre</p>${liens.map(([h, n]) => `<a href="${h}" data-document="${n}">Lire le document</a>`).join('')}</main><footer><a href="/charte.pdf">Charte</a></footer></body></html>`;
const pdfDe = (liens) => run(W1A, 'Chercher le PDF joint', [{ json: { html: presente(liens) } }])[0].json.pdf;
eq(pdfDe([['/f/reponses.pdf', 'Réponses des administrations'], ['/f/rapport.pdf', 'Rapport et sa réponse'], ['/f/s%C3%A9.pdf', 'Synthèse']]), 'https://a.fr/f/s%C3%A9.pdf', 'PDF joint : la synthèse d\'abord');
eq(pdfDe([['/f/reponses.pdf', 'Réponses des administrations'], ['/f/rapport.pdf', 'Rapport et sa réponse']]), 'https://a.fr/f/rapport.pdf', 'PDF joint : le rapport, pas la réponse');
eq([pdfDe([['https://autre.fr/x.pdf', 'Rapport'], ['/prive/x.pdf', 'Rapport'], ['/f/c.pdf', 'Communiqué de presse']]), run(W1A, 'Chercher le PDF joint', [{ json: { html } }])[0].json.pdf], ['', ''], 'PDF joint : ni autre site, ni interdit par robots.txt, ni communiqué ; ni quand la page a son texte');
eq(run(W1A, 'Chercher le PDF joint', [{ json: { html: '<main><ul>' + '<li>I. UN TITRE DE SOMMAIRE ASSEZ LONG POUR FAIRE PLUS DE QUATRE-VINGTS CARACTÈRES, SANS PHRASE</li>'.repeat(20) + '</ul><a href="/f/r.pdf">Le rapport au format PDF</a></main>' } }])[0].json.pdf, 'https://a.fr/f/r.pdf', 'PDF joint : un sommaire ne compte pas comme du texte');
pdfDe([['/f/rapport.pdf', 'Rapport']]);
const exj = run(W1A, 'Extraire', run(W1A, 'Rapprocher le PDF', [{ json: { text: 'Outre-mer. '.repeat(100) } }]));
eq([exj[0].json.origine, exj[0].json.pdf, exj[0].json.titre, exj[0].json.texte.startsWith('Outre-mer.')], ['Page', true, 'Rapport sur les outre-mer', true], 'texte du PDF joint, titre de la page');
eq(run(W1A, 'Extraire', run(W1A, 'Rapprocher le PDF', [{ json: { error: { message: 'timeout' } } }]))[0].json.origine, 'Flux', 'PDF joint illisible : repli sur l\'extrait');
sorties['Extraire'] = ex;
sorties['Chercher le texte déjà rangé'] = [{ json: { records: [] } }];
const cf = run(W1A, 'Compléter la fiche', [{ json: { records: [] } }]);
eq(cf[0].json.actions.map((a) => a[0] + ' ' + a[1]), ['UpdateRecord Fiches_veille', 'AddRecord Liens_vus', 'AddRecord Textes'], 'compléter : actions');
eq([cf[0].json.actions[2][3].Fiche, cf[0].json.actions[2][3].Origine], [901, 'Page'], 'texte rangé avec la fiche');
sorties['Chercher le texte déjà rangé'] = [{ json: { records: [{ id: 60, fields: { Origine: 'Flux' } }] } }];
eq(Object.keys(cf[0].json.actions[0][3]), ['A_traiter', 'Titre', 'Date_publication'], 'compléter : champs');
const cf2 = run(W1A, 'Compléter la fiche', [{ json: { records: [{ id: 5, fields: { Fiche: 777, Lien: 'https://a.fr/actu/canon' } }] } }]);
eq(cf2[0].json.actions, [['UpdateRecord', 'Fiches_veille', 901, cf2[0].json.actions[0][3]], ['UpdateRecord', 'Textes', 60, cf2[0].json.actions[1][3]]], 'canonique connu, extrait remplacé par la page');
eq(cf2[0].json.actions[0][3].Canonique_de, 777, 'canonique connu : doublon');
const ex2 = run(W1A, 'Extraire', [{ json: { autorise: false, raison: 'Lecture interdite par le robots.txt du site' } }]);
eq([ex2[0].json.texte, ex2[0].json.origine, ex2[0].json.lu_le, ex2[0].json.raison], ['Résumé 1', 'Flux', null, 'Lecture interdite par le robots.txt du site'], 'repli sur l\'extrait');
const ex3 = run(W1A, 'Extraire', [{ json: { text: 'Page 1\n\n\n\nPage 2 ' + 'x'.repeat(600), numpages: 2, info: { Title: 'Rapport annuel' } } }]);
eq([ex3[0].json.pdf, ex3[0].json.origine, ex3[0].json.titre], [true, 'Page', 'Rapport annuel'], 'pdf');
sorties['Extraire'] = ex2;
sorties['Chercher le texte déjà rangé'] = [{ json: { records: [{ id: 60, fields: { Origine: 'Page' } }] } }];
eq(run(W1A, 'Compléter la fiche', [{ json: { records: [] } }])[0].json.actions.length, 1, 'un extrait ne remplace pas le texte de la page');
for (const [ancien, extrait, attendu] of [['z'.repeat(5000), ex, 1], ['z'.repeat(5000), ex2, 1], ['court', ex, 2]]) {
  sorties['Extraire'] = extrait;
  sorties['Chercher le texte déjà rangé'] = [{ json: { records: [{ id: 60, fields: { Origine: 'Agent', Texte: ancien } }] } }];
  eq(run(W1A, 'Compléter la fiche', [{ json: { records: [{ id: 5, fields: { Fiche: 901 } }] } }])[0].json.actions.length, attendu, 'texte fourni par un agent : gardé s\'il est plus long');
}
sorties['Extraire'] = ex2;
sorties['Chercher le texte déjà rangé'] = [{ json: { error: { message: 'Blocked by access rules' } } }];
sorties['Compléter la fiche'] = run(W1A, 'Compléter la fiche', [{ json: { records: [] } }]);
eq(run(W1A, 'Fiche traitée', [{ json: { actionNum: 1 } }])[0].json.erreur_ecriture, 'Texte non rangé : Blocked by access rules', 'erreur de rangement signalée');
sorties['Compléter la fiche'] = cf2;
const ft = run(W1A, 'Fiche traitée', [{ json: { actionNum: 1 } }]);
eq(run(W1A, 'Bilan', ft)[0].json.lues, 1, 'bilan');
// --- colonne « Contenu_a_lire » de Sources
const regle = (contenu, plus = {}) => {
  sorties['Appel depuis W1'][0].json.fiches = [{ fiche_id: 902, lien: 'https://a.fr/actu/rapport', titre: 'T', extrait: 'Résumé du flux', voie: 'Flux', source: 10, contenu: '', ...plus }];
  sorties['Une fiche à la fois'] = run(W1A, 'Fiches à lire', [{ json: { records: [{ id: 10, fields: { Contenu_a_lire: contenu } }] } }]);
  sorties['Lire robots.txt'] = [{ json: { error: { message: '404' } } }];
  return run(W1A, 'Robots', sorties['Lire robots.txt'])[0].json;
};
const range_ = (r) => { const x = run(W1A, 'Extraire', [{ json: r }])[0].json; return [x.texte, x.origine]; };
eq(['', 'Automatique', 'Page', 'PDF joint', 'Résumé du flux', 'À la main'].map((c) => regle(c).autorise), [true, true, true, true, false, false], 'réglage : pages lues ou non');
eq(range_(regle('Résumé du flux')), ['Résumé du flux', 'Flux'], 'réglage « Résumé du flux » : le résumé est rangé');
eq(range_(regle('À la main')), ['', ''], 'réglage « À la main » : rien n\'est rangé');
eq(range_(regle('À la main', { voie: 'Formulaire', extrait: 'Collé par un agent' })), ['Collé par un agent', 'Agent'], 'réglage « À la main » : ce qu\'un agent a fourni reste');
eq([regle('À la main', { a_la_demande: true }).autorise, regle('Résumé du flux', { a_la_demande: true }).autorise], [true, true], 'réglage : une demande d\'un agent fait lire la page');
const longue = '<main><p>' + 'Une phrase de la page, assez longue pour compter comme du vrai texte dans la mesure faite. '.repeat(20) + '</p><a href="/f/r.pdf">Rapport</a></main>';
const courte = '<main><p>Voici le rapport.</p><a href="/f/r.pdf">Rapport</a></main>';
eq(['', 'Page', 'PDF joint'].map((c) => { regle(c); return [longue, courte].map((h) => run(W1A, 'Chercher le PDF joint', [{ json: { html: h } }])[0].json.pdf !== ''); }), [[false, true], [false, false], [true, true]], 'réglage : PDF cherché au besoin, jamais ou toujours');
sorties['Appel depuis W1'][0].json.fiches[0].source = 10;
eq(run(W1A, 'Fiches à lire', [{ json: { error: { message: 'Grist' } } }])[0].json.fiche.contenu_a_lire, '', 'Sources illisible : lecture automatique');
sorties['Lire les sources'] = [{ json: { records: [{ id: 10, fields: { Contenu_a_lire: 'Résumé du flux' } }] } }];
const aRelire = (source) => run(W1, 'Relectures', [{ json: { records: [{ id: 7, fields: { Collecte_le: now - 7200, Lien: 'https://a.fr/x', Origine_texte: 'Flux', Voie_entree: 'Flux', Source: source } }] } }])[0].json.fiches.length;
eq([aRelire(10), aRelire(11)], [0, 1], 'réglage : pas de seconde lecture d\'une page qu\'on ne lit pas');
console.log(ok, 'réussis,', ko, 'échecs');
