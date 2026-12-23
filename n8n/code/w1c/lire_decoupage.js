// Contrôle le découpage : un numéro de lien ou de ligne inconnu est écarté, un titre ou un extrait qui n'est pas dans la lettre aussi.
const ctx = $('Une lettre à la fois').item.json;
const d = $('Préparer la lettre').item.json;
const r = $input.item.json;
const { reglages, albert, lettre, source } = ctx;
const sansAccents = (t) => sansMarques(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const compact = (t) => sansAccents(t).replace(/[^a-z0-9]+/g, '');
const matiere = compact(d.texte);
const present = (t) => { const c = compact(t); return c.length > 0 && matiere.includes(c); };
let contenu = '';
let erreur = '';
let articles = lettre.articles || []; // flux RSS reçu par Outlook : un article par élément, rien à découper
const sujets = [];
// Texte d'un sujet : les lignes de la synthèse, puis les articles qu'elle cite, avec leur adresse
const prises = new Set();
function lireSujet(s) {
  const numeros = lignesChoisies(s.lignes, d.lignes.length).filter((n) => !prises.has(n));
  if (!numeros.length) return;
  numeros.forEach((n) => prises.add(n));
  const brut = numeros.map((n) => d.lignes[n - 1]);
  const passage = brut.map(texteDeLigne);
  const cites = [...new Set(brut.join(' ').match(/\[lien \d+\]/g) || [])].map((m) => d.liens.find((l) => l.n === Number(m.slice(6, -1)))).filter(Boolean);
  const propose = texteDeLigne(s.titre).replace(/\s+/g, ' ');
  const mots = new Set(sansAccents(passage.join(' ')).split(/[^a-z0-9]+/));
  const motsDuTitre = sansAccents(propose).split(/[^a-z0-9]+/).filter((m) => m.length >= 4);
  // un seul mot très court (« Vous », pas un sigle comme « PISA ») est un mot coupé par la mise en forme
  const fidele = motsDuTitre.length > 0 && !(motsDuTitre.length === 1 && propose.length < 5 && propose !== propose.toUpperCase()) && motsDuTitre.every((m) => mots.has(m));
  const abreger = (t) => (t.length <= 120 ? t : t.slice(0, 119).replace(/\s+\S*$/, '') + '…');
  const sansTitre = passage.length > 1 && compact(passage[0]) === compact(propose) ? passage.slice(1) : passage;
  sujets.push({ ligne: numeros[0], titre: abreger(fidele ? propose : passage.join(' ').replace(/^[\s\-–•·*]+/, '')), passage: sansTitre.join('\n'),
    cites: cites.map((l) => {
      const nom = l.intitule.replace(/^[\s(,;:.–-]+|[\s(),;:–-]+$/g, '');
      return { lien: l.lien, nom: !nom || /^https?:/i.test(nom) ? nomDuSite(l.lien) : couper(nom, 150) };
    }) });
}
if (d.demander) {
  if (r.error) erreur = 'Albert ne répond pas : ' + message(r.error);
  else {
    const choix = (r.choices || [])[0] || {};
    contenu = String((choix.message && choix.message.content) || '');
    // Les articles sont lus un à un : une réponse coupée avant la fin garde ceux qui sont complets
    let entier = null;
    try { entier = JSON.parse(contenu.slice(contenu.indexOf('{'), contenu.lastIndexOf('}') + 1)); } catch (e) { /* réponse coupée : objet par objet */ }
    const liste = entier && Object.values(entier).find(Array.isArray);
    const objets = liste ? liste.map((x) => JSON.stringify(x)) : contenu.match(/\{[^{}]*\}/g) || [];
    const vus = new Set();
    for (const o of objets) {
      let a;
      try { a = JSON.parse(o); } catch (e) { continue; }
      if (!a || typeof a !== 'object') continue;
      if (source.sujets) { if (sujets.length < reglages.articles_max) lireSujet(a); continue; }
      const lien = d.liens.find((l) => l.n === Number(a.lien));
      if (!lien || vus.has(lien.n)) continue;
      vus.add(lien.n);
      const titre = sansMarques(a.titre).replace(/\s+/g, ' ');
      const extrait = typeof a.extrait === 'string' ? sansMarques(a.extrait) : '';
      articles.push({ lien: lien.lien, titre: present(titre) ? couper(titre, 300) : lien.intitule.length >= 20 ? couper(lien.intitule, 300) : '',
        extrait: present(extrait) && compact(extrait) !== compact(titre) ? couper(extrait, 2000) : '' });
    }
    if (!contenu.trim()) erreur = 'Albert a renvoyé une réponse vide' + (choix.finish_reason ? ' (' + choix.finish_reason + ')' : '');
    else if (!/\{/.test(contenu)) erreur = 'Découpage illisible (JSON attendu)';
    else if (choix.finish_reason === 'length') erreur = 'Lettre trop longue : seuls ses ' + (source.sujets ? sujets.length + ' premiers sujets' : articles.length + ' premiers articles') + ' ont été relevés';
    else if (source.sujets && !sujets.length) erreur = 'Aucun sujet exploitable dans la réponse d\'Albert : une seule fiche pour toute la synthèse';
    articles = articles.slice(0, reglages.articles_max);
  }
}
if (!erreur && d.coupee) erreur = 'Lettre trop longue : la fin n\'a pas été lue';
// Les liens d'une lettre passent souvent par un compteur de clics : on cherche la vraie adresse, sauf si le lien mène déjà au site de la source
const domaine = nomDuSite(source.site);
articles.forEach((a) => { const h = nomDuSite(a.lien); a.suivre = !lettre.articles && !(domaine && (h === domaine || h.endsWith('.' + domaine))); });
const trace = d.demander ? [['AddRecord', 'Demandes_IA', null, { Type: 'Découpage de lettre', Statut: erreur && !articles.length && !sujets.length ? 'Erreur' : 'Proposée', Modele: albert.modele,
  Version_consigne: albert.version, Contexte: d.contexte, Reponse: couper(contenu, 5000), Erreur: erreur, Traitee_le: Math.floor(Date.now() / 1000) }]] : [];
return { json: { articles, sujets, erreur, trace, suivre: articles.some((a) => a.suivre) } };
