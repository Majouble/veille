const M = require('../liseuse/liseuse-moteur.js');
const { tables, maintenant } = require('./donnees-test.js');
let ok = 0, ko = 0; const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : ko++; if (!s) console.log('ÉCHEC', m, '\n  obtenu', JSON.stringify(a), '\n  attendu', JSON.stringify(b)); };
const t = { config: tables.Config, axes: tables.Axes, tags: tables.Tags, sources: tables.Sources, utilisateurs: tables.Utilisateurs, lectures: tables.Lectures, fiches: tables.Fiches_veille };
const m = M.preparer(t);
eq([m.config.liseuse.lot_cartes, m.config.liseuse.periode_jours, m.config.publics.length], [3, 30, 4], 'config fusionnée');
eq([m.utilisateur.role, m.utilisateur.axesSuivis, m.utilisateur.axesReferent], ['Contributeur', [1, 2], [2]], 'utilisateur');
const ids = (e) => M.fichesAffichees(m, { periode: 0, ...e }, maintenant).map((f) => f.id);
eq(ids({ onglet: 'fonds' }), [1, 4], 'fonds : retenues et archivées seulement, plus récent d’abord');
eq(ids({ onglet: 'fonds', sujets: '1' }), [1], 'fonds : mes sujets');
eq(ids({ onglet: 'fonds', favoris: '1' }), [1], 'fonds : favoris');
eq(ids({ onglet: 'fonds', sujets: '1', favoris: '1', axe: '3' }), [], 'filtres cumulés');
eq(ids({ onglet: 'qualifier' }).sort(), [2, 5, 6], 'à qualifier : sans rejetée ni retenue');
eq(ids({ onglet: 'qualifier', nature: 'Opérationnel', sujets: '1' }).sort(), [2, 5, 6], 'à qualifier : les filtres du fonds ne jouent pas');
eq(ids({ onglet: 'qualifier', source: '2' }).sort(), [2, 6], 'filtre source');
{
  // Fonds avec articles bruts (Config), favori non qualifié, tri, blocs et avis d'Albert
  const bruts = M.preparer({ ...t, config: { id: [1], Cle: ['veille.liseuse'], Valeur: ['{"articles_bruts": true}'] } });
  eq(M.fichesAffichees(bruts, { onglet: 'fonds', periode: 0 }, maintenant).length, 5, 'articles_bruts : tout sauf les rejetées');
  const midi = Date.UTC(2026, 11, 10, 11) / 1000, J = 86400;
  const lignes = [
    { id: 1, Source: 2, Collecte_le: midi, IA_score: 3 }, { id: 2, Source: 3, Collecte_le: midi + 3600, IA_score: 1, IA_axe: 3 }, { id: 3, Source: 3, Collecte_le: midi, IA_score: 2 },
    { id: 4, Source: 1, Collecte_le: midi + J, IA_score: 1 }, { id: 5, Source: 0, Collecte_le: midi + 7200, IA_score: 1, Voie_entree: 'Formulaire' },
    { id: 6, Source: 1, Collecte_le: midi + 2 * J, Date_publication: Date.UTC(2026, 11, 9) / 1000, IA_score: 1, IA_base: 'Titre seul' },
    { id: 7, Source: 3, Collecte_le: midi + 3600, IA_score: 1, Interet: '2 Moyen' }, { id: 8, Source: 2, Collecte_le: midi, Confirmation_demandee: true, Axe_file: 2, IA_score: 1 },
    { id: 9, Source: 2, Collecte_le: midi, Confirmation_demandee: true, Axe_file: 3, IA_score: 3 }];
  const cles = ['id', 'Source', 'Collecte_le', 'Date_publication', 'Voie_entree', 'IA_score', 'IA_axe', 'IA_base', 'Interet', 'Confirmation_demandee', 'Axe_file'];
  const fiches = Object.fromEntries(cles.map((c) => [c, lignes.map((l) => l[c] ?? (c === 'IA_base' ? 'Texte' : null))]));
  fiches.Statut = lignes.map(() => 'À qualifier'); fiches.IA_statut = lignes.map(() => 'Proposée');
  const x = M.preparer({ ...t, fiches, lectures: { id: [1], Fiche: [4], Favori: [true] } });
  const liste = M.fichesAffichees(x, { onglet: 'qualifier', periode: 0 }, midi + 3 * J);
  eq(liste.map((f) => f.id), [4, 7, 2, 3, 9, 8, 1, 5, 6], 'tri : jour affiché décroissant, puis source alphabétique, sans source à la fin');
  eq(M.blocs(x, liste).map((b) => [b.cle, b.fiches.map((f) => f.id)]), [['confirmer', [8]], ['equipe', [5]], ['fort', [1]], ['moyen', [7, 3]], ['sansavis', [6]], ['faible', [4, 2]], ['attente', [9]]],
    'blocs : une lecture ajoutée par une personne n\'est jamais « faible », un titre seul est sans avis, l\'intérêt d\'une personne prime');
  eq([x.parFiche.get(2).nomAxe, x.parFiche.get(2).axeParIa, M.droits({ ...x.utilisateur, role: 'Lecteur', axesReferent: [3] }, x.parFiche.get(2)).qualifier], ['Cybersécurité', true, false], 'axe d\'Albert : range la fiche, sans donner de droit');
  eq(M.fichesAffichees(x, { onglet: 'fonds', favoris: '1', periode: 0 }, midi + 3 * J).map((f) => f.id), [4], 'un favori non qualifié reste trouvable');
  eq(M.fichesAffichees(x, { onglet: 'qualifier', interet: '2', periode: 0 }, midi + 3 * J).map((f) => f.id), [7, 3], 'filtre intérêt');
  eq(M.actionEcarter([x.parFiche.get(4), x.parFiche.get(2)]), ['BulkUpdateRecord', 'Fiches_veille', [4, 2], { Statut: ['Rejeté', 'Rejeté'], Motif_rejet: ['Sans intérêt', 'Sans intérêt'] }], 'écarter en une fois');
}
{
  // Lues et non lues : première ouverture, point de départ par onglet, arrivée dans le fonds, tout marquer comme lu
  const J = 86400, n = maintenant;
  const fiches = { id: [1, 2, 3, 4, 5, 6], Statut: ['À qualifier', 'À qualifier', 'Retenu', 'Retenu', 'À qualifier', 'Archivé'], Collecte_le: [n - J, n - 8 * J, n - 30 * J, n - 30 * J, n - J, n - 30 * J],
    Qualifie_le: [null, null, n - J, n - 9 * J, null, n], Voie_entree: ['Flux', 'Flux', 'Flux', 'Flux', 'Formulaire', 'Flux'], Signale_par_email: Array(6).fill('Claire.Martin@exemple.gouv.fr') };
  const vide = { id: [] };
  const a = M.preparer({ ...t, fiches, lectures: vide, maintenant: n });
  const non = (x) => ['qualifier', 'fonds'].map((o) => M.nonLues(x, o).map((f) => f.id));
  eq(non(a), [[1], [3]], 'première ouverture : 7 derniers jours ; collectée par n8n avec mon compte : non lue ; ajoutée par moi : lue ; archivée : pas nouvelle');
  const poses = M.actionsPremierReperes(a);
  eq(poses.map((x) => [x[0], x[1], x[3].Lu_le, x[3].Fiche]), [['AddRecord', 'Lectures', n - 7 * J, undefined], ['AddRecord', 'Lectures', n - 7 * J, undefined]], 'points de départ posés sans fiche');
  const lectures = { id: [10, 11, 12], Fiche: [0, 0, 2], Note: [poses[0][3].Note, poses[1][3].Note, ''], Lu_le: [n - 7 * J, n - 7 * J, null] };
  const b = M.preparer({ ...t, fiches, lectures, maintenant: n + 5 * J });
  eq([M.actionsPremierReperes(b), non(b)], [[], [[1, 2], [3]]], 'le point de départ ne bouge pas avec le temps ; remise en non lue : compte même si elle est ancienne');
  const { faire, annuler } = M.actionsToutLu(b, M.nonLues(b, 'qualifier'), n);
  eq(faire, [['UpdateRecord', 'Lectures', 10, { Lu_le: n - J }], ['UpdateRecord', 'Lectures', 12, { Lu_le: n }]], 'tout lu : jusqu\'à la dernière fiche montrée, dans cet onglet seulement');
  eq(annuler, [['UpdateRecord', 'Lectures', 10, { Lu_le: n - 7 * J }], ['UpdateRecord', 'Lectures', 12, { Lu_le: null }]], 'tout lu : annulation');
  const c = M.preparer({ ...t, fiches, lectures: { id: [1], Fiche: [0], Lu_le: [n], Note: [''] }, maintenant: n });
  eq(non(c), [[1], [3]], 'ligne sans fiche ni note (adresse demandée à Grist) : pas un point de départ');
}
eq(M.confirmationsPourMoi(m).map((f) => f.id), [2], 'confirmation pour le référent');
eq([M.attendConfirmation(m.utilisateur, m.parFiche.get(2)), M.attendConfirmation({ ...m.utilisateur, axesReferent: [] }, m.parFiche.get(2)), M.attendConfirmation({ ...m.utilisateur, role: 'Animateur', axesReferent: [] }, m.parFiche.get(2))], [false, true, true], 'le référent confirme, les autres attendent');
eq(M.confirmationsPourMoi({ ...m, utilisateur: { ...m.utilisateur, axesReferent: [] } }), [], 'confirmation : pas pour un non-référent');
eq(ids({ onglet: 'fonds', recherche: 'ECOLES somme' }), [1], 'recherche sans accents ni casse');
eq(ids({ onglet: 'fonds', recherche: 'inondation' }), [1], 'recherche dans les tags');
eq(ids({ onglet: 'fonds', periode: 30 }), [1], 'période 30 jours');
eq(ids({ onglet: 'fonds', axe: '3' }), [4], 'filtre axe');
eq(ids({ onglet: 'fonds', typeSource: 'Institutionnel' }), [1, 4], 'type de source');
const f2 = m.parFiche.get(2), f5 = m.parFiche.get(5), f4 = m.parFiche.get(4);
eq([M.droits(m.utilisateur, f2).qualifier, M.droits(m.utilisateur, f4).qualifier, M.droits(m.utilisateur, f2).signaler], [true, true, true], 'un contributeur qualifie dans tous les axes');
eq([M.droits(m.utilisateur, f5).relancer, M.droits(m.utilisateur, f4).relancer], [true, true], 'relancer');
const lecteur = M.droits({ ...m.utilisateur, role: 'Lecteur', axesReferent: [] }, f2);
eq([lecteur.signaler, lecteur.qualifier, lecteur.relancer, lecteur.fileAQualifier], [false, false, false, false], 'lecteur : ni ajout ni qualification');
eq(M.actionSignalement({ lien: 'https://ex.fr/a', pourquoi: 'x', question: ' Quel axe ? ' })[3].Question_confirmation, 'Quel axe ?', 'une question vaut demande de confirmation');
const sansQuestion = M.actionSignalement({ lien: 'https://ex.fr/a', pourquoi: 'x', confirmation: true, question: '' })[3];
eq([sansQuestion.Confirmation_demandee, sansQuestion.Question_confirmation], [true, ''], 'confirmation demandée sans question');
eq(M.actionAnnulerConfirmation(5)[3], { Confirmation_demandee: false, Question_confirmation: '' }, 'demande annulée');
eq('Confirmation_demandee' in M.actionSignalement({ lien: 'https://ex.fr/a', pourquoi: 'x', question: ' ' })[3], false, 'ajout sans confirmation : colonne non écrite');
eq(M.texteAffichable({ texte_integral: 'cfc' }, m.parFiche.get(2)), true, 'cfc couvert');
eq(M.texteAffichable({ texte_integral: 'licence_ouverte' }, m.parFiche.get(2)), false, 'licence ouverte');
eq(Object.keys(M.controlerSignalement({ lien: 'exemple.fr', source: 'nouvelle', nomSource: ' ' }, m.config)), ['lien', 'source'], 'signalement invalide');
eq(M.controlerSignalement({ lien: 'https://ex.fr' }, m.config), {}, 'commentaire facultatif');
const siteDe = (site) => new Map([[1, { id: 1, site }]]);
eq(['https://www2.assemblee-nationale.fr/x', 'https://localtis.banquedesterritoires.fr/a', 'https://faux-banquedesterritoires.fr/', 'https://fr/', 'pas un lien']
  .map((l) => [siteDe('http://www2.assemblee-nationale.fr/feeds'), siteDe('https://www.banquedesterritoires.fr/flux')].map((s) => M.sourcesDuLien(l, s).length)),
  [[1, 0], [0, 1], [0, 0], [1, 1], [0, 0]], 'source reconnue par le site, sous-domaine compris');
eq(M.actionNouvelleSource({ lien: 'https://www.ex.fr/a/b?c', nomSource: ' Ex ', relever: false })[3], { Nom: 'Ex', Site: 'https://www.ex.fr/', Rythme: 'Quotidien', Licence: 'À vérifier', Active: false }, 'nouvelle source, non relevée par défaut');
eq(M.actionSignalement({ lien: 'https://www.ex.fr/a', titre: ' Mon titre ', pourquoi: 'x' })[3].Titre, 'Mon titre', 'titre saisi gardé');
eq(M.actionSignalement({ lien: ' https://www.ex.fr/a ', commentaire: 'Intéressant', source: '2', usagesPressentis: ['Formation'], axePressenti: '2', extrait: '' }),
  ['AddRecord', 'Fiches_veille', null, { Titre: 'Sans titre (ex.fr)', Lien: 'https://www.ex.fr/a', Source: 2, Commentaire_analyste: 'Intéressant', Usages_pressentis: ['L', 'Formation'], Axe_pressenti: 2, Extrait: '', Voie_entree: 'Formulaire', Statut: 'À qualifier' }], 'action signalement');
const toutes = { qualification_obligatoires: ['resume', 'axe', 'nature', 'publics', 'interet', 'usages', 'droits', 'diffusion', 'commentaire'] };
eq(Object.keys(M.controlerQualification({ usages: ['Newsletter'] }, toutes)), ['resume', 'axe', 'nature', 'publics', 'interet', 'droits', 'diffusion', 'commentaire'], 'RG-05, tout exigé');
eq(Object.keys(M.controlerQualification({ usages: ['Newsletter'] }, m.config)), ['axe'], 'RG-05, par défaut : axe seul');
eq(M.controlerQualification({ axe: '2' }, m.config), {}, 'axe seul suffit');
eq(Object.keys(M.controlerQualification({}, { qualification_obligatoires: [] })), [], 'rien d\'exigé');
eq(M.actionQualification(2, { resume: ' R ', axe: '2', nature: 'Opérationnel', tags: ['2'], publics: ['Second degré'], interet: '2 Moyen', usages: ['Formation'], droits: 'Droits réservés', diffusion: 'Public', commentaire: '' }, true)[3],
  { Resume: 'R', Axe: 2, Nature: 'Opérationnel', Tags: ['L', 2], Publics: ['L', 'Second degré'], Interet: '2 Moyen', Usages: ['L', 'Formation'], Droits: 'Droits réservés', Diffusion: 'Public', Commentaire_analyste: '', Statut: 'Retenu', Motif_rejet: '' }, 'action retenir');
eq(M.actionLecture(m.parFiche.get(1), { favori: false }), ['UpdateRecord', 'Lectures', 1, { Favori: false }], 'lecture existante');
eq(M.actionLecture(f2, {}), ['AddRecord', 'Lectures', null, { Fiche: 2 }], 'première lecture');
eq(M.normaliserLien('https://www.Ex.fr/a/?utm_source=x#h', m.config.dedoublonnage.parametres_suivi), 'https://ex.fr/a', 'normalisation');
// propriétaire : toutes les lignes d'Utilisateurs sont visibles, la sienne n'est pas la première
const equipe = { id: [1, 7], Email: ['paul.durand@ex.fr', 'Claire.Martin@ex.fr'], Agent: [1, 7], Axes_referent: [['L', 2], null] };
const mesLectures = { id: [4], Fiche: [1], Agent_email: ['claire.martin@ex.fr'] };
eq(M.emailConnecte(equipe, mesLectures), 'claire.martin@ex.fr', 'adresse prise dans ses lectures');
const moi = M.preparer({ ...t, utilisateurs: equipe, lectures: mesLectures });
eq([moi.utilisateur.agent, moi.utilisateur.axesReferent, M.attendConfirmation(moi.utilisateur, moi.parFiche.get(2))], [7, [], true], 'propriétaire : sa ligne, pas la première');
eq(M.emailConnecte(equipe, { id: [] }), '', 'aucune lecture : adresse inconnue');
eq(M.preparer({ ...t, utilisateurs: equipe, lectures: { id: [] } }).utilisateur, null, 'adresse inconnue : personne au hasard');
eq(M.preparer({ ...t, utilisateurs: equipe, lectures: { id: [] }, email: 'paul.durand@ex.fr' }).utilisateur.agent, 1, 'adresse donnée par Grist');
// texte récupéré : bruit de la page retiré, début utile repris à défaut d'extrait
const vrai = 'Les universités accueillent chaque année davantage d’étudiants, alors que leurs moyens progressent moins vite que leurs effectifs.';
const page = 'Note thématique\n\n-\n\n- Envoyer à un ami\n\n- Partager cette page sur Facebook\n\nLe 27 novembre à 15h07\n\n' + vrai + '\n- Un vrai point';
eq(M.nettoyerTexte(page), 'Note thématique\n\nLe 27 novembre à 15h07\n\n' + vrai + '\n- Un vrai point', 'texte nettoyé');
eq([M.debutDuTexte(page), M.debutDuTexte(page, 40), M.debutDuTexte('Court')], [vrai, 'Les universités accueillent chaque…', ''], 'début du texte');
// synthèse de presse : articles cités séparés du texte, adresses http seulement
eq(M.articlesCites('Un sujet.\n\nArticles cités :\n- La Croix : https://x.fr/a\n- Piège : javascript:alert(1)'), { texte: 'Un sujet.', cites: [{ nom: 'La Croix', lien: 'https://x.fr/a' }] }, 'articles cités');
eq(M.articlesCites('Texte ordinaire\n- a : b'), { texte: 'Texte ordinaire\n- a : b', cites: [] }, 'texte sans article cité');
// Albert : ce que devient sa proposition selon ce que l'agent garde
const propose = { id: 9, ia: { resume: 'Une synthèse.', axe: 3 } };
eq([M.issueProposition({ ia: null }, { axe: 3 }), M.issueProposition(propose, null), M.issueProposition(propose, { axe: '3', resume: '' }), M.issueProposition(propose, { axe: '2', resume: 'une synthese.' }),
  M.issueProposition(propose, { axe: '2', resume: 'Autre' }), M.issueProposition(propose, { axe: '2', resume: 'Autre' }, true)], ['', 'Rejetée', 'Validée', 'Validée', 'Rejetée', 'Validée'], 'issue de la proposition');
eq(M.actionsTexteFourni({ id: 9 }, 'T', 4, false).map((x) => [x[0], x[1], x[2], x[3].Fiche]), [['UpdateRecord', 'Textes', 4, undefined]], 'texte remplacé, sans Albert');
eq(m.config.traitements.prequalification, false, 'Albert désactivé par défaut');
// Tags et thèmes absents des listes, suggérés par Albert
{
  const F = { ...tables.Fiches_veille };
  const mettre = (col, v) => { F[col] = F.id.map((id) => v[id] ?? ''); };
  mettre('IA_statut', { 5: 'Proposée', 6: 'Proposée' });
  mettre('IA_tags_absents', { 5: 'exercices ; Statistique publique', 6: 'pirates ; Divers ; INONDATIONS' });
  mettre('IA_theme_absent', { 1: 'Recherche', 3: 'Recherche', 5: 'recherches', 6: 'Climat', 2: t.axes.Nom[0] });
  const n = M.preparer({ ...t, fiches: F });
  eq(n.parFiche.get(5).ia.tagsAbsents, [{ libelle: 'Exercice', propose: true }, { libelle: 'Statistique publique', propose: false }], 'tags absents : déjà proposé ou nouveau');
  eq([n.parFiche.get(6).ia.tags, n.parFiche.get(6).ia.tagsAbsents], [[3, 1], []], 'tags absents : fusionné ou validé depuis, repris ; abandonné, écarté');
  const vu = (role) => { const d = M.aDecider({ ...n, utilisateur: { ...n.utilisateur, role } }); return [d.themes.map((x) => [x.theme, x.fiches.map((f) => f.id)]), d.tags.map((g) => g.libelle)]; };
  eq(vu('Animateur').map((x) => JSON.stringify(x)), ['[["Recherche",[1,5]],["Climat",[6]]]', '["Exercice"]'], 'à décider : thèmes regroupés, sans les fiches rejetées ni les axes existants');
  eq(vu('Contributeur'), [[], []], 'à décider : animateur seulement');
}
eq(M.actionRedemanderIa({ id: 6, lien: 'https://x.fr', origineTexte: 'Flux' })[3], { IA_statut: 'Demandée', A_traiter: true }, 'redemander avec le seul extrait : la page est relue');
eq([{ lien: 'https://x.fr', origineTexte: 'Page' }, { lien: 'https://x.fr', origineTexte: 'Agent' }, { lien: '', origineTexte: '' }].map((f) => 'A_traiter' in M.actionRedemanderIa(f)[3]), [false, false, false], 'redemander : page déjà lue, texte fourni ou sans lien, pas de relecture');
const coupe = 'Certains journalistes\nse bornent à relayer (20\nMinutes), le stress (Le\nDauphiné Libéré,\nRTL).\nParcoursup\nLes médias rappellent :\n- un point\nsur deux lignes\n- un autre\n\nle paragraphe suivant';
eq(M.nettoyerTexte(coupe), 'Certains journalistes se bornent à relayer (20 Minutes), le stress (Le Dauphiné Libéré, RTL).\nParcoursup\nLes médias rappellent :\n- un point sur deux lignes\n- un autre\n\nle paragraphe suivant', 'phrases coupées recollées, titres, puces et paragraphes gardés');
eq(M.lireCites('Le Monde : https://a.fr/x\n- https://b.fr/y\n\n'), { erreur: '', cites: [{ nom: 'Le Monde', lien: 'https://a.fr/x' }, { nom: 'b.fr', lien: 'https://b.fr/y' }] }, 'articles cités saisis');
eq(M.lireCites('Le Monde').erreur, 'Le Monde', 'article cité sans adresse');
eq(M.articlesCites(M.avecCites('Sujet', [{ nom: 'A', lien: 'https://a.fr' }])), { texte: 'Sujet', cites: [{ nom: 'A', lien: 'https://a.fr' }] }, 'articles cités : écrits puis relus');
eq([M.avecCites('Sujet', []), M.actionCorrection(4, { titre: 'T', datePublication: null })], ['Sujet', ['UpdateRecord', 'Fiches_veille', 4, { Titre: 'T', Date_publication: null }]], 'correction : seulement les champs corrigés');
eq(M.nettoyerTexte('La carte des formations sur\nParcoursup, ouverte par\nÉdouard Geffray\n(TF1).'), 'La carte des formations sur Parcoursup, ouverte par Édouard Geffray (TF1).', 'phrase coupée avant un nom propre');
console.log(ok, 'réussis,', ko, 'échecs');
