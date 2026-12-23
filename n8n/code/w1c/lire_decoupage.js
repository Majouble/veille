// Contrôle le découpage : un numéro de lien inconnu est écarté, un titre ou un extrait qui n'est pas dans la lettre aussi.
const ctx = $('Une lettre à la fois').item.json;
const d = $('Préparer la lettre').item.json;
const r = $input.item.json;
const { reglages, albert, lettre, source } = ctx;
const compact = (t) => sansMarques(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '');
const matiere = compact(d.texte);
const present = (t) => { const c = compact(t); return c.length > 0 && matiere.includes(c); };
let contenu = '';
let erreur = '';
let articles = lettre.articles || []; // flux RSS reçu par Outlook : un article par élément, rien à découper
if (d.demander) {
  if (r.error) erreur = 'Albert ne répond pas : ' + message(r.error);
  else {
    const choix = (r.choices || [])[0] || {};
    contenu = String((choix.message && choix.message.content) || '');
    // Les articles sont lus un à un : une réponse coupée avant la fin garde ceux qui sont complets
    const objets = contenu.match(/\{[^{}]*\}/g) || [];
    const vus = new Set();
    for (const o of objets) {
      let a;
      try { a = JSON.parse(o); } catch (e) { continue; }
      const lien = d.liens.find((l) => l.n === Number(a.lien));
      if (!lien || vus.has(lien.n)) continue;
      vus.add(lien.n);
      const titre = sansMarques(a.titre).replace(/\s+/g, ' ');
      const extrait = typeof a.extrait === 'string' ? sansMarques(a.extrait) : '';
      articles.push({ lien: lien.lien, titre: present(titre) ? couper(titre, 300) : lien.intitule.length >= 20 ? couper(lien.intitule, 300) : '',
        extrait: present(extrait) && compact(extrait) !== compact(titre) ? couper(extrait, 2000) : '' });
    }
    if (!/\{/.test(contenu)) erreur = 'Découpage illisible (JSON attendu)';
    else if (choix.finish_reason === 'length') erreur = 'Lettre trop longue : seuls ses ' + articles.length + ' premiers articles ont été relevés';
    articles = articles.slice(0, reglages.articles_max);
  }
}
if (!erreur && d.coupee) erreur = 'Lettre trop longue : la fin n\'a pas été lue';
// Les liens d'une lettre passent souvent par un compteur de clics : on cherche la vraie adresse, sauf si le lien mène déjà au site de la source
const domaine = nomDuSite(source.site);
articles.forEach((a) => { const h = nomDuSite(a.lien); a.suivre = !lettre.articles && !(domaine && (h === domaine || h.endsWith('.' + domaine))); });
const trace = d.demander ? [['AddRecord', 'Demandes_IA', null, { Type: 'Découpage de lettre', Statut: erreur && !articles.length ? 'Erreur' : 'Proposée', Modele: albert.modele,
  Version_consigne: albert.version, Contexte: d.contexte, Reponse: couper(contenu, 5000), Erreur: erreur, Traitee_le: Math.floor(Date.now() / 1000) }]] : [];
return { json: { articles, erreur, trace, suivre: articles.some((a) => a.suivre) } };
