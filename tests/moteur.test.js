const M = require('../liseuse/liseuse-moteur.js');
const { tables, maintenant } = require('./donnees-test.js');
let ok = 0, ko = 0; const eq = (a, b, m) => { const s = JSON.stringify(a) === JSON.stringify(b); s ? ok++ : ko++; if (!s) console.log('ÉCHEC', m, '\n  obtenu', JSON.stringify(a), '\n  attendu', JSON.stringify(b)); };
const t = { config: tables.Config, axes: tables.Axes, tags: tables.Tags, sources: tables.Sources, utilisateurs: tables.Utilisateurs, lectures: tables.Lectures, fiches: tables.Fiches_veille };
const m = M.preparer(t);
eq([m.config.liseuse.lot_cartes, m.config.liseuse.periode_jours, m.config.publics.length], [3, 30, 4], 'config fusionnée');
eq([m.utilisateur.role, m.utilisateur.axesSuivis, m.utilisateur.axesReferent], ['Contributeur', [1, 2], [2]], 'utilisateur');
const ids = (e) => M.fichesAffichees(m, { periode: 0, ...e }, maintenant).map((f) => f.id);
eq(ids({ onglet: 'fonds' }), [5, 1, 2, 6, 4], 'tout le fonds, jamais rejetée, plus récent d’abord');
eq(ids({ onglet: 'sujets' }), [1, 2, 6], 'mes sujets');
eq(ids({ onglet: 'favoris' }), [1], 'favoris');
eq(ids({ onglet: 'qualifier' }), [2, 6, 5], 'file : confirmations pour moi, mes axes, puis les autres');
eq(M.confirmationsPourMoi(m).map((f) => f.id), [2], 'confirmation pour le référent');
eq([M.attendConfirmation(m.utilisateur, m.parFiche.get(2)), M.attendConfirmation({ ...m.utilisateur, axesReferent: [] }, m.parFiche.get(2)), M.attendConfirmation({ ...m.utilisateur, role: 'Animateur', axesReferent: [] }, m.parFiche.get(2))], [false, true, true], 'le référent confirme, les autres attendent');
eq(M.confirmationsPourMoi({ ...m, utilisateur: { ...m.utilisateur, axesReferent: [] } }), [], 'confirmation : pas pour un non-référent');
eq(ids({ onglet: 'fonds', statut: 'qualifiees' }), [1, 4], 'statut qualifiées');
eq(ids({ onglet: 'fonds', statut: 'aqualifier' }), [5, 2, 6], 'statut à qualifier');
eq(ids({ onglet: 'fonds', recherche: 'ECOLES somme' }), [1], 'recherche sans accents ni casse');
eq(ids({ onglet: 'fonds', recherche: 'inondation' }), [1], 'recherche dans les tags');
eq(ids({ onglet: 'fonds', periode: 30 }), [5, 1, 2, 6], 'période 30 jours');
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
eq(Object.keys(M.controlerSignalement({ lien: 'exemple.fr', pourquoi: '' }, m.config)), ['lien', 'pourquoi'], 'signalement invalide');
eq(M.controlerSignalement({ lien: 'https://ex.fr', pourquoi: 'x'.repeat(281) }, m.config).pourquoi, '280 caractères au plus (281 saisis)', 'pourquoi trop long');
eq(M.actionSignalement({ lien: 'https://www.ex.fr/a', titre: ' Mon titre ', pourquoi: 'x' })[3].Titre, 'Mon titre', 'titre saisi gardé');
eq(M.actionSignalement({ lien: ' https://www.ex.fr/a ', pourquoi: 'Intéressant', usagesPressentis: ['Formation'], axePressenti: '2', extrait: '' }),
  ['AddRecord', 'Fiches_veille', null, { Titre: 'Sans titre (ex.fr)', Lien: 'https://www.ex.fr/a', Pourquoi: 'Intéressant', Usages_pressentis: ['L', 'Formation'], Axe_pressenti: 2, Extrait: '', Voie_entree: 'Formulaire', Statut: 'À qualifier' }], 'action signalement');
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
console.log(ok, 'réussis,', ko, 'échecs');
