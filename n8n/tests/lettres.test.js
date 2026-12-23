// Rejoue les nœuds Code de W1c (lettres d'information) sur des mails et des réponses fictifs.
const fs = require('fs');
const { fonction } = require('./bac.js');
const W = JSON.parse(fs.readFileSync('../W1c_Lecture_des_lettres.json'));
let ok = 0, ko = 0;
const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : ko++; if (!s) console.log('ÉCHEC', m, '\n  obtenu', JSON.stringify(a), '\n  attendu', JSON.stringify(b)); };
const now = Math.floor(Date.now() / 1000);
let sorties = {};
function run(nom, entree) {
  const n = W.nodes.find((x) => x.name === nom);
  const $ = (x) => { const s = sorties[x]; if (!s) throw new Error('Pas de sortie pour ' + x); return { first: () => s[0], all: () => s, item: s[0] }; };
  const f = fonction(['$', '$input'], n.parameters.jsCode);
  return (sorties[nom] = n.parameters.mode === 'runOnceForEachItem' ? entree.map((item) => f($, { item })) : f($, { first: () => entree[0], all: () => entree }));
}
const records = (l) => [{ json: { records: l.map(([id, fields]) => ({ id, fields })) } }];
const refus = (fn) => { try { fn(); return ''; } catch (e) { return e.message; } };
// --- structure du workflow
const noms = new Set(W.nodes.map((n) => n.name));
eq(Object.entries(W.connections).flatMap(([a, c]) => [a, ...c.main.flat().map((x) => x.node)]).filter((n) => !noms.has(n)), [], 'liaisons vers des nœuds existants');
eq(W.nodes.flatMap((n) => [...JSON.stringify(n.parameters).matchAll(/\$\('((?:[^'\\]|\\.)*)'\)/g)].map((m) => m[1])).filter((n) => !noms.has(n)), [], 'nœuds cités dans le code');
// --- départ commun
const LETTRE = `<html><head><title>x</title><style>a{}</style></head><body>
<a href="https://clic.routeur.fr/miroir">Voir en ligne</a><table>
<tr><td><a href="https://clic.routeur.fr/c/1"><img src="i.png" alt="Universités : un plan de continuité renforcé"></a></td></tr>
<tr><td><h2><a href="https://clic.routeur.fr/c/1">Universités : un plan de continuité renforcé</a></h2><p>Le ministère présente un plan pour les établissements.</p><a href="https://clic.routeur.fr/c/2">Lire la suite</a></td></tr>
<tr><td><a href="https://www.source.fr/actu/42?utm_source=lettre&id=7">Données personnelles : la CNIL sanctionne &amp; explique</a></td></tr>
<tr><td><a href="http://192.168.1.10/admin">Interne</a> <a href="http://serveur/x">Machine</a></td></tr></table>
<p>Pour vous désabonner, <a href="https://clic.routeur.fr/c/99">cliquez ici</a>. <a href="https://www.linkedin.com/x">LinkedIn</a> <a href="mailto:a@b.fr">Écrire</a> <a href="https://clic.routeur.fr/c/98">Se désinscrire</a></p></body></html>`;
const mail = (o = {}) => ({ json: { html: LETTRE, text: 'x', subject: 'Lettre n° 12', date: new Date((now - 3600) * 1000).toISOString(), messageId: '<abc@routeur.fr>',
  from: { value: [{ address: 'Lettre@source.fr', name: 'Source' }], text: 'x' }, headers: { 'authentication-results': 'Authentication-Results: mx; dkim=pass; dmarc=pass' }, ...o } });
const SOURCES = [[1, { Nom: 'Source', Site: 'https://source.fr', Active: true, Adresse_expediteur: 'lettre@source.fr', Axes: ['L', 3] }],
  [2, { Nom: 'AEF', Site: 'https://aef.fr', Active: true, Payante: true, Adresse_expediteur: 'autre@x.fr ; @aef.fr' }], [3, { Nom: 'Éteinte', Active: false, Adresse_expediteur: 'n@eteinte.fr' }]];
function depart(mails, { prequalification = true, sources = SOURCES } = {}) {
  sorties = { 'Mails reçus': mails };
  run('Réglages', mails);
  sorties['Lire la configuration'] = records([[1, { Cle: 'veille.traitements', Valeur: JSON.stringify({ extraction: true, prequalification }) }], [2, { Cle: 'veille.consignes_albert', Valeur: '{"modele":"m","version":"4"}' }]]);
  run('Configuration', sorties['Lire la configuration']);
  sorties['Lire les sources'] = Array.isArray(sources) ? records(sources) : [{ json: sources }];
  sorties['Lire les fiches récentes'] = records([]);
  return run('Reconnaître la source', sorties['Lire les fiches récentes']).map((i) => i.json);
}
const reponse = (o, fin = 'stop') => ({ json: { choices: [{ finish_reason: fin, message: { content: typeof o === 'string' ? o : JSON.stringify(o) } }] } });
function decouper(m, albert, redirections = {}, options) {
  depart([m], options);
  sorties['Une lettre à la fois'] = [sorties['Reconnaître la source'][0]];
  const p = run('Préparer la lettre', sorties['Une lettre à la fois']);
  run('Lire le découpage', p[0].json.demander ? [albert] : p);
  let entree = sorties['Lire le découpage'];
  if (entree[0].json.suivre) entree = run('Liens à suivre', entree).map((i) => ({ json: { statusCode: 302, headers: redirections[i.json.lien] ? { location: redirections[i.json.lien] } : {} } }));
  return run('Articles de la lettre', entree)[0].json;
}
// --- expéditeurs
let l = depart([mail(), mail({ from: { value: [{ address: 'alerte@envoi.aef.fr' }] } }), mail({ from: { value: [{ address: 'faux@pasaef.fr' }] } }), mail({ from: { value: [{ address: 'n@eteinte.fr' }] } }),
  mail({ headers: { 'authentication-results': 'mx; dmarc=fail' } }), mail({ from: 'Source <lettre@source.fr>', html: undefined, textHtml: '<p>a</p>', messageId: undefined, metadata: { 'message-id': '<m1@x>' }, headers: undefined })]);
eq(l.map((x) => x.retenu), [true, true, false, false, false, true], 'expéditeurs reconnus : adresse, domaine, format simple');
eq([l[0].source.axes, l[1].source.payante, l[2].expediteur, l[5].lettre.id, l[5].lettre.html], [[3], true, 'faux@pasaef.fr', 'mail:m1@x', '<p>a</p>'], 'source et lettre');
eq(/Relancez cette exécution/.test(refus(() => depart([mail()], { sources: { error: 'panne' } }))), true, 'Grist en panne : arrêt en erreur, mails non perdus');
// --- demande
decouper(mail(), reponse({ articles: [] }));
const p = sorties['Préparer la lettre'][0].json;
eq(p.liens.map((x) => x.lien), ['https://clic.routeur.fr/c/1', 'https://clic.routeur.fr/c/2', 'https://www.source.fr/actu/42?utm_source=lettre&id=7'], 'liens de service, sociaux et internes sans numéro');
eq([/https?:/.test(JSON.stringify(p.corps)), p.texte.includes('renforcé [lien 1]'), p.demander], [false, true, true], 'aucune adresse envoyée à Albert');
// --- découpage
const bon = { articles: [{ titre: 'Universités : un plan de continuité renforcé', extrait: 'Le ministère présente un plan pour les établissements.', lien: 1 },
  { titre: 'Titre inventé', extrait: 'Extrait inventé', lien: 3 }, { titre: 'Autre', extrait: null, lien: 77 }, { titre: 'Sans lien', extrait: null, lien: null }] };
let r = decouper(mail(), reponse(bon), { 'https://clic.routeur.fr/c/1': 'https://www.ministere.fr/plan?utm_medium=email' });
eq(r.elements.map((e) => [e.titre, e.extrait, e.lien, e.lien_normalise, e.voie]), [
  ['Universités : un plan de continuité renforcé', 'Le ministère présente un plan pour les établissements.', 'https://www.ministere.fr/plan', 'https://ministere.fr/plan', 'Lettre'],
  ['Données personnelles : la CNIL sanctionne & explique', '', 'https://www.source.fr/actu/42?id=7', 'https://source.fr/actu/42?id=7', 'Lettre']], 'articles : vrai lien, rien d\'inventé');
eq([sorties['Liens à suivre'].length, r.avertissement, r.trace[0][1], r.trace[0][3].Type], [1, '', 'Demandes_IA', 'Découpage de lettre'], 'lien direct non suivi, trace');
eq(decouper(mail(), reponse(bon), { 'https://clic.routeur.fr/c/1': 'http://10.0.0.5/x' }).elements.length, 1, 'redirection vers le réseau interne écartée');
eq(decouper(mail(), reponse(bon), {}).elements[0].lien, 'https://clic.routeur.fr/c/1', 'sans redirection : lien de départ');
r = decouper(mail(), reponse('{"articles": [{"titre": "Universités : un plan de continuité renforcé", "extrait": null, "lien": 1}, {"titre": "Donn', 'length'));
eq([r.elements.length, /trop longue/.test(r.avertissement)], [1, true], 'réponse coupée : articles complets gardés');
// --- lettre entière
r = decouper(mail(), { json: { error: { message: '503' } } });
eq([r.elements.length, r.elements[0].titre, r.elements[0].lien, r.elements[0].identifiant, /Albert ne répond pas/.test(r.avertissement), /\[lien/.test(r.elements[0].contenu), r.elements[0].contenu.length > 0], [1, 'Lettre n° 12', '', 'mail:abc@routeur.fr', true, false, true], 'Albert en panne : la lettre devient une fiche');
r = decouper(mail(), null, {}, { prequalification: false });
eq([r.elements.length, r.avertissement, r.trace], [1, '', []], 'Albert désactivé');
r = decouper(mail({ from: { value: [{ address: 'a@aef.fr' }] } }), reponse({ articles: [] }));
eq([r.elements[0].contenu, r.elements[0].extrait.length > 0], ['', true], 'source payante : extrait seulement');
// --- Safe Links et texte simple
r = decouper(mail({ html: '<p><a href="https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fwww.source.fr%2Fa%2F1&amp;data=05">Un article sur les crues en Bretagne</a></p>' }), reponse({ articles: [{ titre: 'Un article sur les crues en Bretagne', lien: 1 }] }));
eq(r.elements[0].lien, 'https://www.source.fr/a/1', 'Safe Links déplié');
decouper(mail({ html: '', text: 'Crues en Bretagne\nhttps://www.source.fr/a/2.\nSe désabonner : https://www.source.fr/z' }), reponse({ articles: [] }));
eq(sorties['Préparer la lettre'][0].json.liens.map((x) => x.lien), ['https://www.source.fr/a/2'], 'lettre en texte simple');
// --- flux RSS rangé par Outlook dans un dossier de la boîte
{
  const rss = (n, o = {}) => ({ json: { subject: 'Dépêche ' + n, date: new Date((now - n * 3600) * 1000).toISOString(), from: undefined, html: `<html><body><p>&nbsp;</p><a href="https://www.aef.fr/depeche/${n}">Afficher l'article...</a></body></html>`, ...o } });
  const l = depart([rss(1), rss(2, { html: '', text: "Un chapô.\nAfficher l'article... <https://www.aef.fr/depeche/2>\n" }), rss(3, { html: '<a href="https://inconnu.fr/3">Afficher l’article…</a>' }), mail()]);
  eq(l.map((x) => [x.retenu, x.source ? x.source.nom : x.raison]), [[false, "Article RSS : aucune source n'a ce site (inconnu.fr)"], [true, 'Source'], [true, 'AEF']], 'RSS : source trouvée par le lien, articles groupés');
  sorties['Une lettre à la fois'] = [sorties['Reconnaître la source'][2]];
  const p = run('Préparer la lettre', sorties['Une lettre à la fois']);
  run('Lire le découpage', p);
  const r = run('Articles de la lettre', sorties['Lire le découpage'])[0].json;
  eq([p[0].json.demander, sorties['Lire le découpage'][0].json.suivre, r.trace], [false, false, []], 'RSS : sans Albert ni lien à suivre');
  eq(r.elements.map((e) => [e.titre, e.extrait, e.lien, e.date]), [['Dépêche 1', '', 'https://www.aef.fr/depeche/1', now - 3600], ['Dépêche 2', 'Un chapô.', 'https://www.aef.fr/depeche/2', now - 7200]], 'RSS : titre, extrait, lien et date');
}
// --- synthèse de presse : une fiche par sujet
{
  const lien = (n, nom) => `<a href="https://presse${n}.fr/a?utm_source=x">${nom}</a>`;
  const html = `<h1>À retenir</h1><p>Parcoursup ouvre (${lien(1, 'Le Monde')}).</p><h2>Parcoursup</h2><h3>Les évolutions</h3><p>La dernière session ouvre (${lien(2, 'La Croix')}, ${lien(3, 'L’Humanité')}).</p>
    <h2>Mouvement lycéen</h2><p>Le décret est examiné (${lien(4, 'France Info')}).</p><ul><li>Un rassemblement est prévu à Rennes (${lien(5, 'Actu.fr')}).</li></ul><p>Parcoursup, encore (${lien(2, 'La Croix')}, ${lien(6, 'https://presse6.fr')}).</p>`;
  const sources = [[1, { ...SOURCES[0][1], Contenu_a_lire: 'Sujets de la lettre' }]];
  const albert = reponse({ sujets: [{ titre: 'Parcoursup', lignes: [[3, 5], [9, 9]] }, { titre: 'Mouvement lycéen', lignes: [[6, 7]] }, { titre: 'Colère des professeurs', lignes: [8, 99] }, { titre: 'Répété', lignes: [[3, 4]] }, { titre: 'Hors', lignes: [[50, 60]] }] });
  const r = decouper(mail({ html }), albert, {}, { sources });
  const envoi = sorties['Préparer la lettre'][0].json.corps.messages[1].content;
  eq([/\[§5\] La dernière session ouvre \(La Croix, L’Humanité\)\./.test(envoi), /lien \d|https?:\/\/presse[1-5]/.test(envoi)], [true, false], 'synthèse : lignes numérotées, sans lien ni adresse');
  eq(r.elements.map((e) => [e.titre, e.lien, e.identifiant]), [['Parcoursup', '', 'mail:abc@routeur.fr#3'], ['Mouvement lycéen', '', 'mail:abc@routeur.fr#6'], ['Un rassemblement est prévu à Rennes (Actu.fr).', '', 'mail:abc@routeur.fr#8']], 'une fiche par sujet, titre inventé remplacé, lignes jamais reprises deux fois');
  eq(r.elements[0].contenu, 'Les évolutions\nLa dernière session ouvre (La Croix, L’Humanité).\nParcoursup, encore (La Croix, https://presse6.fr).\n\nArticles cités :\n- La Croix : https://presse2.fr/a\n- L’Humanité : https://presse3.fr/a\n- presse6.fr : https://presse6.fr/a', 'texte du sujet mot pour mot, puis articles cités');
  eq([sorties['Lire le découpage'][0].json.suivre, r.avertissement], [false, ''], 'synthèse : aucun lien suivi');
  const q = run('Préparer la recherche', sorties['Articles de la lettre']);
  const t = run('Trier', q.map((x) => ({ json: { records: x.json.sorte === 'source' ? [{ id: 1, fields: {} }] : [] } })))[0].json;
  eq([t.actions[1][3].Titre.length, t.actions[1][3].Lien], [3, ['', '', '']], 'synthèse : fiches écrites sans lien');
  for (const [lignes, attendu] of [['§6-§7', 1], [['[§6] à [§7]'], 1], [[{ debut: 6, fin: 7 }], 1], [[6, 7], 1], ['aucune', 0]]) {
    const x = decouper(mail({ html }), reponse({ sujets: [{ titre: 'Mouvement lycéen', lignes }] }), {}, { sources });
    eq([x.elements[0].titre, /Aucun sujet exploitable/.test(x.avertissement), attendu ? x.elements[0].extrait : ''], attendu ? ['Mouvement lycéen', false, 'Le décret est examiné (France Info).'] : ['Lettre n° 12', true, ''], 'lignes écrites autrement : ' + JSON.stringify(lignes));
  }
  const breve = '<p>Vous</p><p>NousIls partage les conseils de lecture du ministère pour les vacances de Noël, dans le cadre du programme « En vacances, je lis aussi », ouvert à tous les élèves.</p>';
  eq(decouper(mail({ html: breve }), reponse({ sujets: [{ titre: 'Vous', lignes: [[1, 2]] }] }), {}, { sources }).elements[0].titre, 'Vous NousIls partage les conseils de lecture du ministère pour les vacances de Noël, dans le cadre du programme « En…', 'titre réduit à un mot coupé : début du passage, abrégé');
  eq(decouper(mail({ html }), reponse(''), {}, { sources }).avertissement, 'Albert a renvoyé une réponse vide (stop)', 'réponse vide signalée');
  eq(decouper(mail({ html }), { json: { error: { message: '503' } } }, {}, { sources }).elements.map((e) => e.titre), ['Lettre n° 12'], 'synthèse, Albert en panne : une seule fiche');
}
{ // mail Word : la source coupe les paragraphes, la mise en forme coupe les mots
  const word = '<p class="MsoNormal">Certains <b>journalistes\r\nse bornent</b> à relayer (20\r\nMinutes) dans Le\r\nHuff Post.<o:p></o:p></p><p><b>Vous</b><b>NousIls</b> partage\r\nses conseils.</p>';
  decouper(mail({ html: word }), reponse(bon));
  eq(sorties['Préparer la lettre'][0].json.texte, 'Certains journalistes se bornent à relayer (20 Minutes) dans Le Huff Post.\nVousNousIls partage ses conseils.', 'sauts de ligne de la source ignorés');
}
// --- suite commune avec W1
decouper(mail(), reponse(bon), { 'https://clic.routeur.fr/c/1': 'https://www.ministere.fr/plan' });
const q = run('Préparer la recherche', sorties['Articles de la lettre']);
let t = run('Trier', q.map((x) => ({ json: { records: x.json.sorte === 'source' ? [{ id: 1, fields: {} }] : [] } })))[0].json;
eq(t.actions.map((a) => a[1]), ['Liens_vus', 'Fiches_veille', 'Journal_collecte', 'Demandes_IA'], 'écritures');
eq([t.actions[1][3].Voie_entree, t.actions[1][3].Axe_pressenti, t.plan.journal.Nb_nouveaux, t.plan.journal.Vitrine_saturee], [['Lettre', 'Lettre'], [3, 3], 2, false], 'fiches et journal');
run('Fiches créées', [{ json: { retValues: [[1, 2], [70, 71], 5, 6] } }]);
eq(run('Préparer la lecture', [{ json: {} }])[0].json.fiches.map((f) => [f.fiche_id, f.voie, f.source]), [[70, 'Lettre', 1], [71, 'Lettre', 1]], 'lecture demandée à W1a');
t = run('Trier', q.map((x) => ({ json: { records: x.json.sorte === 'lien' ? [{ id: 1, fields: { Lien: 'https://ministere.fr/plan', Identifiant: 'x' } }] : x.json.sorte === 'source' ? [{ id: 1, fields: {} }] : [] } })))[0].json;
eq(t.actions[1][3].Titre.length, 1, 'article déjà vu par un flux : pas de seconde fiche');
console.log(ok + ' réussis, ' + ko + ' échecs');
process.exit(ko ? 1 : 0);
