/* =====================================================================
   Veille — moteur de la liseuse : règles, sans affichage ni accès au document
   ---------------------------------------------------------------------
   Tout ce qui se calcule sans toucher à la page : lecture des tables Grist en fiches, droits de la personne
   connectée, filtres et recherche, contrôles avant écriture, actions Grist à envoyer. Testé seul (tests/moteur.test.js).

   Définit (window.LiseuseMoteur) : COLONNES, TABLES, VALEURS, lignes, liste, versListe, normaliserTexte, normaliserLien,
     lireConfig, emailConnecte, preparer, droits, fichesAffichees, texteAffichable, nettoyerTexte, articlesCites, debutDuTexte, controlerSignalement, controlerQualification, obligatoires,
     actionSignalement, demandeConfirmation, actionQualification, actionRejet, actionLecture, nonLues, actionsPremierReperes, actionsToutLu, actionSujets, actionRelance, actionConfirmation, actionAnnulerConfirmation, confirmationsPourMoi,
     issueProposition, actionDemanderIa, actionsTexteFourni.
   Utilise : rien (fonctions pures).
   ===================================================================== */
(function (racine) {
  "use strict";

  /* ---------- Noms du modèle v0.4.9 : un renommage dans Grist se reporte ici, et seulement ici ---------- */
  const TABLES = {
    fiches: "Fiches_veille", lectures: "Lectures", utilisateurs: "Utilisateurs", agents: "Agents", axes: "Axes",
    tags: "Tags", sources: "Sources", config: "Config", textes: "Textes", liens: "Liens_vus", demandes: "Demandes_IA",
  };
  const COLONNES = {
    fiche: {
      titre: "Titre", lien: "Lien", lienNormalise: "Lien_normalise", source: "Source", typeMedia: "Type_media",
      datePublication: "Date_publication", collecteLe: "Collecte_le", voie: "Voie_entree", extrait: "Extrait",
      pourquoi: "Pourquoi", usagesPressentis: "Usages_pressentis", axePressenti: "Axe_pressenti", signalePar: "Signale_par",
      signaleParEmail: "Signale_par_email", texteDisponible: "Texte_disponible", origineTexte: "Origine_texte",
      doublonDe: "Doublon_de", procheDe: "Proche_de", resume: "Resume", axe: "Axe", nature: "Nature", tags: "Tags",
      publics: "Publics", interet: "Interet", usages: "Usages", statut: "Statut", motifRejet: "Motif_rejet",
      commentaire: "Commentaire_analyste", droits: "Droits", diffusion: "Diffusion", axeFile: "Axe_file", qualifieLe: "Qualifie_le",
      aTraiter: "A_traiter",
      iaStatut: "IA_statut", iaBase: "IA_base", iaResume: "IA_resume", iaAxe: "IA_axe", iaTags: "IA_tags", iaScore: "IA_score",
      iaTagsAbsents: "IA_tags_absents", iaThemeAbsent: "IA_theme_absent",
      confirmationDemandee: "Confirmation_demandee", questionConfirmation: "Question_confirmation", confirmationPar: "Confirmation_par", confirmationParNom: "Confirmation_par_nom",
    },
    lecture: { agentEmail: "Agent_email", fiche: "Fiche", luLe: "Lu_le", favori: "Favori", note: "Note", propose: "Propose_newsletter" },
    utilisateur: { email: "Email", agent: "Agent", axesSuivis: "Axes_suivis", axesReferent: "Axes_referent", role: "Role_veille", bureau: "Bureau" },
    axe: { nom: "Nom", actif: "Actif", ordre: "Ordre" },
    tag: { libelle: "Libelle", axe: "Axe", statut: "Statut", remplacePar: "Remplace_par" },
    source: { nom: "Nom", site: "Site", active: "Active", rythme: "Rythme", typeSource: "Type_source", licence: "Licence", couvertCfc: "Couvert_CFC", payante: "Payante" },
  };
  /* ---------- Listes fermées (les autres sont dans Config) ---------- */
  const VALEURS = {
    statuts: { aQualifier: "À qualifier", retenu: "Retenu", rejete: "Rejeté", archive: "Archivé" },
    usages: ["Newsletter", "Formation", "Proposé au fonds"],
    interets: ["1 Faible", "2 Moyen", "3 Fort"],
    droits: ["Licence ouverte", "Citation courte seulement", "Droits réservés", "À vérifier"],
    typesMedia: ["Article", "Rapport", "Texte officiel", "Vidéo", "Podcast", "Données", "Publication sur un réseau social"],
    diffusions: ["Public", "Interne sous-direction", "Interne bureau"],
    motifsRejet: ["Doublon", "Hors périmètre", "Peu fiable", "Sans intérêt"],
    periodes: [{ jours: 7, libelle: "7 derniers jours" }, { jours: 30, libelle: "30 derniers jours" },
      { jours: 90, libelle: "3 derniers mois" }, { jours: 365, libelle: "12 derniers mois" }, { jours: 0, libelle: "Toute la période" }],
  };
  // Jour montré sur la carte (aaaa-mm-jj) : publication, colonne Date rangée à minuit UTC ; à défaut collecte, à l'heure de Paris
  const jourParis = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });
  const jourAffiche = (f) => (f.datePublication ? new Date(f.datePublication * 1000).toISOString().slice(0, 10) : f.collecteLe ? jourParis.format(new Date(f.collecteLe * 1000)) : "");
  const VOIES_HUMAINES = ["Formulaire", "Manuel"];
  const DEFAUTS = {
    publics: [], natures: ["Réglementaire et normatif", "Opérationnel", "Stratégique et analyse"], texte_integral: "toutes",
    liseuse: { lot_cartes: 30, periode_jours: 30, articles_bruts: false, non_lues_jours: 7 }, signalement: { extrait_en_contenu: 2000 },
    dedoublonnage: { parametres_suivi: ["utm_", "xtor", "at_", "fbclid", "gclid"] },
    qualification_obligatoires: ["axe"],
    traitements: { extraction: true, prequalification: false }, extraction: { plafond_caracteres: 100000 },
  };

  /* ---------- Lecture des tables (format colonnes de fetchTable) ---------- */
  // { id: [1, 2], Titre: ["a", "b"] } → [{ id: 1, Titre: "a" }, { id: 2, Titre: "b" }]
  function lignes(table) {
    if (!table || !Array.isArray(table.id)) return [];
    const colonnes = Object.keys(table);
    return table.id.map((_, i) => Object.fromEntries(colonnes.map((c) => [c, table[c][i]])));
  }
  // Liste Grist ["L", a, b] → [a, b] ; toute autre valeur → []
  const liste = (v) => (Array.isArray(v) && v[0] === "L" ? v.slice(1) : []);
  const versListe = (tableau) => ["L", ...tableau];
  const ref = (v) => (typeof v === "number" && v > 0 ? v : 0);

  const normaliserTexte = (t) => String(t ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

  // Libellés comparés sans casse, accents, ponctuation ni pluriel (même règle que n8n/code/libelles.js)
  const cleLibelle = (t) => normaliserTexte(t).replace(/[^a-z0-9]+/g, " ").trim().split(" ").map((m) => (m.length > 3 ? m.replace(/[sx]$/, "") : m)).join(" ");
  const trouverTag = (tags, libelle) => tags.find((g) => cleLibelle(g.libelle) === cleLibelle(libelle));

  // Même règle que n8n et que la formule Grist (spécifications, « Jeux de test »)
  function normaliserLien(brut, suivi) {
    let u;
    try { u = new URL(String(brut ?? "").trim()); } catch (_) { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    const hote = u.hostname.toLowerCase().replace(/^www\./, "");
    const params = [...u.searchParams.entries()].filter(([nom]) => {
      const n = nom.toLowerCase();
      return !suivi.some((s) => (s.endsWith("_") ? n.startsWith(s) : n === s));
    });
    const chemin = u.pathname.replace(/\/+$/, "");
    const requete = params.length ? "?" + new URLSearchParams(params).toString() : "";
    return "https://" + hote + (u.port ? ":" + u.port : "") + chemin + requete;
  }

  // Clés veille.* de Config ; une valeur absente ou illisible prend la valeur par défaut
  function lireConfig(tableConfig) {
    const res = JSON.parse(JSON.stringify(DEFAUTS));
    for (const l of lignes(tableConfig)) {
      const cle = String(l.Cle || "");
      if (!cle.startsWith("veille.")) continue;
      const nom = cle.slice(7);
      if (!(nom in res)) continue;
      try {
        const v = JSON.parse(l.Valeur);
        res[nom] = res[nom] && typeof res[nom] === "object" && !Array.isArray(res[nom]) && v && typeof v === "object" ? { ...res[nom], ...v } : v;
      } catch (_) { /* valeur illisible : défaut */ }
    }
    return res;
  }

  /* ---------- Personne connectée ----------
     Un propriétaire ou l'animateur voit toutes les lignes d'Utilisateurs : la première n'est pas forcément la sienne.
     Les lectures, elles, sont toujours les siennes (RG-17) : leur adresse dit qui est connecté. */
  const memeEmail = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
  // adresse de la personne connectée, ou "" si les tables lues ne permettent pas de trancher
  function emailConnecte(utilisateurs, lectures) {
    const lignesUtilisateurs = lignes(utilisateurs);
    if (lignesUtilisateurs.length === 1) return lignesUtilisateurs[0][COLONNES.utilisateur.email] || "";
    const emails = new Set(lignes(lectures).map((l) => String(l[COLONNES.lecture.agentEmail] || "").trim().toLowerCase()).filter(Boolean));
    return emails.size === 1 ? [...emails][0] : "";
  }

  /* ---------- Lues et non lues, pour la personne connectée ----------
     Une fiche est lue quand sa ligne de Lectures porte une date Lu_le. Ce qui est arrivé avant le point de départ de la
     personne ne compte pas. Ce point de départ, un par onglet, est aussi dans Lectures (chacun ne voit que ses lignes) :
     une ligne sans fiche, reconnue à sa note, dont Lu_le est la date. */
  const REPERES = { qualifier: "Point de départ des non lues : à qualifier", fonds: "Point de départ des non lues : fonds" };
  const cleRepere = (fiche) => (fiche.statut === VALEURS.statuts.aQualifier ? "qualifier" : "fonds");
  // Dans le fonds, une fiche arrive quand elle est retenue, même si l'article a été collecté bien avant
  const arrivee = (fiche) => (fiche.statut === VALEURS.statuts.retenu && fiche.qualifieLe) || fiche.collecteLe || 0;
  function lireReperes(lectures, depart) {
    const reperes = {};
    for (const [cle, note] of Object.entries(REPERES)) {
      const l = lignes(lectures).filter((x) => !ref(x[COLONNES.lecture.fiche]) && x[COLONNES.lecture.note] === note && x[COLONNES.lecture.luLe])
        .sort((a, b) => b[COLONNES.lecture.luLe] - a[COLONNES.lecture.luLe])[0];
      reperes[cle] = l ? { id: l.id, date: l[COLONNES.lecture.luLe] } : { id: 0, date: depart };
    }
    return reperes;
  }
  function estNonLue(fiche, reperes, utilisateur) {
    if (fiche.lecture) return !fiche.lecture.lu; // sans date : remise en non lue par la personne
    if (fiche.parEquipe && utilisateur && memeEmail(fiche.signaleParEmail, utilisateur.email)) return false; // ajoutée par elle-même
    return arrivee(fiche) > reperes[cleRepere(fiche)].date;
  }
  // Toutes les non lues d'un onglet, sans tenir compte des filtres
  const nonLues = (modele, onglet) => fichesAffichees(modele, { onglet, periode: 0, nonLues: "1" });
  const ligneRepere = (cle, repere, date) => (repere.id ? ["UpdateRecord", TABLES.lectures, repere.id, { [COLONNES.lecture.luLe]: date }]
    : ["AddRecord", TABLES.lectures, null, { [COLONNES.lecture.note]: REPERES[cle], [COLONNES.lecture.luLe]: date }]);
  // Première ouverture : le point de départ est fixé, sinon il avancerait chaque jour
  const actionsPremierReperes = (modele) => Object.entries(modele.reperes).filter(([, r]) => !r.id).map(([cle, r]) => ligneRepere(cle, r, r.date));
  // Tout marquer comme lu : le point de départ avance jusqu'à la dernière fiche montrée ; une fiche arrivée entre-temps reste non lue.
  // « annuler » remet l'état d'avant.
  function actionsToutLu(modele, fiches, maintenant) {
    const faire = [], annuler = [];
    for (const [cle, repere] of Object.entries(modele.reperes)) {
      const dates = fiches.filter((f) => !f.lecture && cleRepere(f) === cle).map(arrivee);
      if (!dates.length || !repere.id) continue;
      faire.push(ligneRepere(cle, repere, Math.max(...dates)));
      annuler.push(ligneRepere(cle, repere, repere.date));
    }
    for (const f of fiches.filter((x) => x.lecture)) {
      faire.push(actionLecture(f, { luLe: maintenant }));
      annuler.push(actionLecture(f, { luLe: null }));
    }
    return { faire, annuler };
  }

  /* ---------- Modèle : fiches, référentiels, lectures et personne connectée ---------- */
  function preparer(t) {
    const C = COLONNES;
    const config = lireConfig(t.config);
    const axes = lignes(t.axes).map((a) => ({ id: a.id, nom: a[C.axe.nom] || "", actif: a[C.axe.actif] !== false, ordre: a[C.axe.ordre] || 0 }))
      .sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom, "fr"));
    const parAxe = new Map(axes.map((a) => [a.id, a]));
    const tags = lignes(t.tags).map((g) => ({ id: g.id, libelle: g[C.tag.libelle] || "", axe: ref(g[C.tag.axe]), statut: g[C.tag.statut] || "", remplacePar: ref(g[C.tag.remplacePar]) }))
      .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr"));
    const parTag = new Map(tags.map((g) => [g.id, g]));
    const sources = new Map(lignes(t.sources).map((s) => [s.id, {
      id: s.id, nom: s[C.source.nom] || "", typeSource: s[C.source.typeSource] || "", licence: s[C.source.licence] || "",
      site: s[C.source.site] || "", couvertCfc: !!s[C.source.couvertCfc], payante: !!s[C.source.payante],
    }]));
    const email = t.email || emailConnecte(t.utilisateurs, t.lectures);
    const u = (email && lignes(t.utilisateurs).find((l) => memeEmail(l[C.utilisateur.email], email))) || null;
    const utilisateur = u ? {
      email: u[C.utilisateur.email] || "", agent: ref(u[C.utilisateur.agent]), role: u[C.utilisateur.role] || "",
      bureau: u[C.utilisateur.bureau] || "", axesSuivis: liste(u[C.utilisateur.axesSuivis]), axesReferent: liste(u[C.utilisateur.axesReferent]),
    } : null;
    const lectures = new Map();
    for (const l of lignes(t.lectures)) {
      const fiche = ref(l[C.lecture.fiche]);
      if (!fiche || lectures.has(fiche)) continue;
      lectures.set(fiche, { id: l.id, lu: !!l[C.lecture.luLe], favori: !!l[C.lecture.favori], note: l[C.lecture.note] || "",
        propose: !!l[C.lecture.propose] });
    }
    const maintenant = t.maintenant || Math.floor(Date.now() / 1000);
    const reperes = lireReperes(t.lectures, maintenant - config.liseuse.non_lues_jours * 86400);
    const F = C.fiche;
    const fiches = lignes(t.fiches).map((f) => {
      const tagsFiche = liste(f[F.tags]).map((id) => parTag.get(id)).filter(Boolean);
      const source = sources.get(ref(f[F.source])) || null;
      const fiche = {
        id: f.id, titre: f[F.titre] || "Sans titre", lien: f[F.lien] || "", lienNormalise: f[F.lienNormalise] || "",
        source, typeMedia: f[F.typeMedia] || "", datePublication: f[F.datePublication] || null, collecteLe: f[F.collecteLe] || null,
        voie: f[F.voie] || "", extrait: f[F.extrait] || "", usagesPressentis: liste(f[F.usagesPressentis]),
        qualifieLe: f[F.qualifieLe] || null, axePressenti: ref(f[F.axePressenti]), signaleParEmail: f[F.signaleParEmail] || "", texteDisponible: !!f[F.texteDisponible],
        origineTexte: f[F.origineTexte] || "", doublonDe: ref(f[F.doublonDe]), procheDe: ref(f[F.procheDe]), resume: f[F.resume] || "",
        axe: ref(f[F.axe]), nature: f[F.nature] || "", tags: tagsFiche.map((g) => g.id), libellesTags: tagsFiche.map((g) => g.libelle),
        publics: liste(f[F.publics]), interet: f[F.interet] || "", usages: liste(f[F.usages]), statut: f[F.statut] || "",
        motifRejet: f[F.motifRejet] || "", commentaire: f[F.commentaire] || f[F.pourquoi] || "", pourquoi: f[F.commentaire] ? f[F.pourquoi] || "" : "", droits: f[F.droits] || "", diffusion: f[F.diffusion] || "",
        axeFile: ref(f[F.axeFile]) || ref(f[F.axe]) || ref(f[F.axePressenti]), aTraiter: !!f[F.aTraiter],
        questionConfirmation: f[F.questionConfirmation] || "", confirmationPar: ref(f[F.confirmationPar]), confirmationParNom: f[F.confirmationParNom] || "",
      };
      fiche.confirmation = fiche.statut === VALEURS.statuts.aQualifier && !!f[F.confirmationDemandee];
      // Propositions d'Albert (RG-10) : à part, tant qu'un agent ne les a pas reprises
      fiche.iaStatut = f[F.iaStatut] || "";
      const tagsIa = liste(f[F.iaTags]).map((id) => parTag.get(id)).filter(Boolean);
      // Tags suggérés hors liste : validés ou fusionnés depuis, ils rejoignent les propositions ; abandonnés, ils disparaissent
      const tagsAbsents = [];
      for (const libelle of String(f[F.iaTagsAbsents] || "").split(";").map((x) => x.trim()).filter(Boolean)) {
        const connu = trouverTag(tags, libelle);
        const valide = connu && [connu, parTag.get(connu.remplacePar)].find((g) => g && g.statut === "Validé");
        if (valide) { if (!tagsIa.includes(valide)) tagsIa.push(valide); }
        else if (!connu || connu.statut === "Proposé") tagsAbsents.push({ libelle: connu ? connu.libelle : libelle, propose: !!connu });
      }
      const axeIa = parAxe.get(ref(f[F.iaAxe]));
      fiche.ia = fiche.iaStatut !== "Proposée" ? null : {
        resume: f[F.iaResume] || "", base: f[F.iaBase] || "", axe: axeIa ? axeIa.id : 0, nomAxe: axeIa ? axeIa.nom : "",
        tags: tagsIa.map((g) => g.id), libellesTags: tagsIa.map((g) => g.libelle), tagsAbsents,
        // un intérêt jugé sur le titre seul ne vaut rien : il n'est pas montré
        interet: f[F.iaBase] === "Titre seul" ? "" : VALEURS.interets[Number(f[F.iaScore]) - 1] || "",
      };
      const theme = f[F.iaThemeAbsent] || "";
      fiche.themeAbsent = axes.some((a) => a.actif && cleLibelle(a.nom) === cleLibelle(theme)) ? "" : theme;
      // Sans axe choisi par une personne, celui d'Albert sert à ranger la fiche ; les droits, eux, ne suivent que Axe_file
      fiche.axeRange = fiche.axeFile || (fiche.ia ? fiche.ia.axe : 0);
      fiche.axeParIa = !fiche.axeFile && !!fiche.axeRange;
      fiche.niveau = VALEURS.interets.indexOf(fiche.interet || (fiche.ia ? fiche.ia.interet : "")) + 1; // 0 : aucun avis
      fiche.parEquipe = VOIES_HUMAINES.includes(fiche.voie);
      fiche.nomAxe = (parAxe.get(fiche.axeRange) || {}).nom || "";
      fiche.lecture = lectures.get(fiche.id) || null;
      fiche.nonLue = estNonLue(fiche, reperes, utilisateur);
      fiche.nomSource = source ? source.nom : "";
      fiche.jour = jourAffiche(fiche);
      fiche.dateTri = fiche.collecteLe || fiche.datePublication || 0;
      fiche.recherche = normaliserTexte([fiche.titre, fiche.extrait, fiche.resume, fiche.commentaire, fiche.ia ? fiche.ia.resume : "", fiche.libellesTags.join(" "), source ? source.nom : ""].join(" "));
      return fiche;
    });
    // colonnes de la confirmation absentes : document installé avant le modèle 0.4.4, la liseuse n'en propose pas
    const confirmationInstallee = !!(t.fiches && t.fiches[F.confirmationDemandee]);
    return { reperes, confirmationInstallee, config, axes, parAxe, tags, parTag, sources, utilisateur, fiches, parFiche: new Map(fiches.map((f) => [f.id, f])) };
  }

  // Pour l'animateur : thèmes qu'Albert n'a su ranger dans aucun axe, les plus fréquents d'abord, et tags qui attendent sa décision
  function aDecider(m) {
    if (!m.utilisateur || m.utilisateur.role !== "Animateur") return { themes: [], tags: [] };
    const themes = new Map();
    for (const f of m.fiches) {
      if (!f.themeAbsent || f.statut === VALEURS.statuts.rejete) continue;
      const cle = cleLibelle(f.themeAbsent);
      if (!themes.has(cle)) themes.set(cle, { theme: f.themeAbsent, fiches: [] });
      themes.get(cle).fiches.push(f);
    }
    return { themes: [...themes.values()].sort((a, b) => b.fiches.length - a.fiches.length || a.theme.localeCompare(b.theme, "fr")), tags: m.tags.filter((g) => g.statut === "Proposé") };
  }
  const actionRetirerTheme = (fiches) => ["BulkUpdateRecord", TABLES.fiches, fiches.map((f) => f.id), { [COLONNES.fiche.iaThemeAbsent]: fiches.map(() => "") }];

  /* ---------- Droits (affichage seulement : les règles d'accès de Grist font foi) ---------- */
  function droits(utilisateur, fiche) {
    const role = utilisateur ? utilisateur.role : "";
    const animateur = role === "Animateur";
    const referent = !!(utilisateur && fiche && utilisateur.axesReferent.includes(fiche.axeFile));
    const contributeur = role === "Contributeur";
    const qualifiable = !!fiche && [VALEURS.statuts.aQualifier, VALEURS.statuts.retenu].includes(fiche.statut);
    return {
      lire: !!utilisateur,
      signaler: !!utilisateur && (animateur || contributeur),
      creerSource: animateur,
      fileAQualifier: !!utilisateur && (animateur || contributeur || utilisateur.axesReferent.length > 0),
      qualifier: qualifiable && (animateur || referent || contributeur),
      fournirTexte: qualifiable && (animateur || contributeur),
      relancer: !!fiche && !!fiche.lien && (animateur || referent || (contributeur && fiche.statut !== VALEURS.statuts.archive)),
    };
  }
  // Fiche confiée à la personne : référent de son axe, ou animateur pour une fiche sans axe (RG-39)
  const estConfiee = (u, f) => !!u && (f.axeFile ? u.axesReferent.includes(f.axeFile) : u.role === "Animateur");
  // Confirmation demandée : le référent (ou l'animateur, sans axe) confirme ; les autres attendent, ou annulent la demande
  const attendConfirmation = (u, f) => f.confirmation && !estConfiee(u, f);
  const aDemandeConfirmation = (u, f) => attendConfirmation(u, f) && !!u && !!u.agent && f.confirmationPar === u.agent;
  const confirmationsEnAttente = (modele) => modele.fiches.filter((f) => attendConfirmation(modele.utilisateur, f));
  const confirmationsPourMoi = (modele) => modele.fiches.filter((f) => f.confirmation && estConfiee(modele.utilisateur, f));

  /* ---------- Fil : onglet, filtres, recherche, tri ---------- */
  function fichesAffichees(modele, etat, maintenant) {
    const S = VALEURS.statuts;
    const u = modele.utilisateur;
    const now = maintenant || Math.floor(Date.now() / 1000);
    const file = etat.onglet === "qualifier";
    let res = modele.fiches.filter((f) => f.statut !== S.rejete); // RG-18 : jamais les fiches rejetées
    if (file) res = res.filter((f) => f.statut === S.aQualifier && droits(u, f).qualifier);
    else { // le fonds : lire d'un côté, trier de l'autre ; un favori reste toujours trouvable
      if (etat.favoris) res = res.filter((f) => f.lecture && f.lecture.favori);
      else if (!modele.config.liseuse.articles_bruts) res = res.filter((f) => f.statut !== S.aQualifier);
      if (etat.sujets) res = res.filter((f) => u && u.axesSuivis.includes(f.axeRange));
    }
    if (etat.axe) res = res.filter((f) => f.axeRange === Number(etat.axe));
    if (etat.source) res = res.filter((f) => f.source && f.source.id === Number(etat.source));
    if (etat.interet) res = res.filter((f) => f.niveau === Number(etat.interet));
    if (etat.typeSource) res = res.filter((f) => f.source && f.source.typeSource === etat.typeSource);
    if (!file) { // rubriques vides avant la qualification
      if (etat.nature) res = res.filter((f) => f.nature === etat.nature);
      if (etat.tag) res = res.filter((f) => f.tags.includes(Number(etat.tag)));
      if (etat.public) res = res.filter((f) => f.publics.includes(etat.public));
    }
    // « gardees » : ouvertes depuis que le filtre est mis, elles ne quittent pas la liste pendant qu'on les lit
    if (etat.nonLues) res = res.filter((f) => f.nonLue || (etat.gardees && etat.gardees.has(f.id)));
    if (Number(etat.periode) > 0 && !etat.nonLues) res = res.filter((f) => f.dateTri >= now - Number(etat.periode) * 86400);
    const mots = normaliserTexte(etat.recherche).split(" ").filter(Boolean);
    if (mots.length) res = res.filter((f) => mots.every((m) => f.recherche.includes(m)));
    return res.sort(parJourPuisSource);
  }
  // Du jour le plus récent au plus ancien ; dans la journée, par source (ordre alphabétique, sans source à la fin)
  const alphabetique = new Intl.Collator("fr", { sensitivity: "base", numeric: true });
  const parJourPuisSource = (a, b) => (a.jour < b.jour ? 1 : a.jour > b.jour ? -1 : 0)
    || !a.nomSource - !b.nomSource || alphabetique.compare(a.nomSource, b.nomSource) || b.dateTri - a.dateTri || b.id - a.id;

  // À qualifier, en blocs. Une fiche ajoutée par une personne n'est jamais rangée d'après l'avis d'Albert.
  const BLOCS = [
    { cle: "confirmer", titre: "À confirmer par vous" }, { cle: "equipe", titre: "Ajoutées par l'équipe" },
    { cle: "fort", titre: "Intérêt fort" }, { cle: "moyen", titre: "Intérêt moyen" },
    { cle: "sansavis", titre: "Sans avis d'Albert" }, { cle: "faible", titre: "Intérêt faible" },
    { cle: "attente", titre: "En attente d'un référent" },
  ];
  function blocDe(u, f) {
    if (f.confirmation) return estConfiee(u, f) ? "confirmer" : "attente";
    if (f.parEquipe) return "equipe";
    return ["sansavis", "faible", "moyen", "fort"][f.niveau];
  }
  const blocs = (modele, fiches) => BLOCS.map((b) => ({ ...b, fiches: fiches.filter((f) => blocDe(modele.utilisateur, f) === b.cle) })).filter((b) => b.fiches.length);

  // RG-19 : le texte intégral s'affiche selon veille.texte_integral
  // Texte récupéré sur une page : sans les puces vides ni les liens de partage qui l'entourent
  const LIEN_DE_PARTAGE = /^(envoyer (à un ami|par (mail|e-mail|courriel))|partager( (cette page|cet article|l['’]article|la page))?( (sur|par|via) .{1,30})?|imprimer( (la|cette) page| l['’]article)?|copier le lien)$/i;
  // Phrase coupée par la mise en forme : la ligne reprend par une minuscule, ou la précédente finit sur une virgule, un mot de liaison ou dans une parenthèse (même règle dans n8n/code/lettre.js)
  const MOT_DE_LIAISON = /(^|[\s’'])(les?|la|une?|des?|du|aux?|à|en|et|ou|sur|par|pour|dans|que|qui|avec|ce|cette|son|sa|ses)$/i;
  function recoller(texte) {
    const lignes = [];
    for (const ligne of texte.split("\n")) {
      const avant = (lignes[lignes.length - 1] || "").trimEnd(), suite = ligne.trim();
      const coupee = avant && suite && !/^[-–•*] /.test(suite) && (/([,(-]|\([^()]{0,200})$/.test(avant) || MOT_DE_LIAISON.test(avant) || (/^[\p{Ll}(]/u.test(suite) && !/[.!?;:]$/.test(avant)));
      if (coupee) lignes[lignes.length - 1] = avant + (/(\(|\p{L}-)$/u.test(avant) ? "" : " ") + suite; else lignes.push(ligne);
    }
    return lignes.join("\n");
  }
  function nettoyerTexte(texte) {
    return recoller(String(texte || "").split("\n").filter((l) => {
      const nu = l.replace(/^[\s\-–•·*|]+/, "").trim();
      return !l.trim() || (nu && !LIEN_DE_PARTAGE.test(nu));
    }).join("\n").replace(/\n{3,}/g, "\n\n").trim());
  }
  // Synthèse de presse (W1c) : la liste des articles cités suit le texte du sujet, une ligne « - nom : adresse » par article
  const TITRE_CITES = "Articles cités :"; // le même dans n8n/code/lettre.js
  function articlesCites(texte) {
    const [avant, liste = ""] = String(texte || "").split(new RegExp("(?:^|\\n)" + TITRE_CITES + "\\n"));
    const cites = liste.split("\n").map((l) => /^- (.+) : (https?:\/\/\S+)$/.exec(l.trim())).filter(Boolean).map(([, nom, lien]) => ({ nom, lien }));
    return cites.length ? { texte: avant.trim(), cites } : { texte: String(texte || ""), cites: [] };
  }
  const avecCites = (texte, cites) => [texte.trim(), cites.length ? TITRE_CITES + "\n" + cites.map((c) => `- ${c.nom} : ${c.lien}`).join("\n") : ""].filter(Boolean).join("\n\n");
  // Saisie de la liste des articles cités : une ligne « nom : adresse » ; rend la première ligne illisible, s'il y en a une
  function lireCites(saisie) {
    const lignes = String(saisie || "").split("\n").map((l) => l.replace(/^\s*-\s*/, "").trim()).filter(Boolean);
    const lus = lignes.map((l) => /^(.*?)\s*:?\s*(https?:\/\/\S+)$/.exec(l));
    const rang = lus.findIndex((m) => !m);
    return { erreur: rang < 0 ? "" : lignes[rang], cites: lus.filter(Boolean).map(([, nom, lien]) => ({ nom: nom || lien.split("/")[2], lien })) };
  }
  // À défaut de résumé et d'extrait : les premiers vrais paragraphes du texte (ni titre, ni date, ni légende)
  function debutDuTexte(texte, max = 700) {
    let debut = "";
    for (const p of nettoyerTexte(texte).split(/\n+/).map((l) => l.trim()).filter((l) => l.length >= 100)) {
      if (debut && debut.length + p.length > max) break;
      debut += (debut ? "\n" : "") + p;
    }
    return debut.length > max ? debut.slice(0, max).replace(/\s+\S*$/, "") + "…" : debut;
  }
  function texteAffichable(config, fiche) {
    const s = fiche.source;
    if (config.texte_integral === "cfc") return !!(s && s.couvertCfc);
    if (config.texte_integral === "licence_ouverte") return !!(s && s.licence === "Licence ouverte");
    return true;
  }

  /* ---------- Contrôles avant écriture ---------- */
  // Site d'une adresse, sans « www. » ni « www2. »
  function siteDuLien(lien) {
    try { return new URL(String(lien).trim()).hostname.toLowerCase().replace(/^www\d*\./, ""); } catch (_) { return ""; }
  }
  // Sources du même site que la lecture ajoutée : une même source peut utiliser un sous-domaine (localtis.exemple.fr et exemple.fr)
  function sourcesDuLien(lien, sources) {
    const site = siteDuLien(lien);
    if (!site) return [];
    return [...sources.values()].filter((s) => {
      const connu = siteDuLien(s.site);
      return !!connu && (connu === site || site.endsWith("." + connu) || connu.endsWith("." + site));
    });
  }
  function controlerSignalement(saisie, config) {
    const erreurs = {};
    if (!normaliserLien(saisie.lien, config.dedoublonnage.parametres_suivi)) erreurs.lien = "Le lien doit commencer par http:// ou https://";
    if (saisie.source === "nouvelle" && !String(saisie.nomSource || "").trim()) erreurs.source = "Donnez un nom à la nouvelle source";
    return erreurs;
  }
  // RG-05 : ce qu'exige « Retenir ». Les rubriques obligatoires sont dans Config (veille.qualification_obligatoires).
  const MANQUES = {
    resume: "Le résumé est obligatoire", axe: "Choisissez un axe", nature: "Choisissez une nature", publics: "Cochez au moins un public",
    interet: "Choisissez un intérêt", usages: "Cochez au moins un usage", droits: "Choisissez les droits", diffusion: "Choisissez une diffusion",
    commentaire: "L'analyse est obligatoire pour la newsletter",
  };
  function obligatoires(config) {
    const l = config.qualification_obligatoires;
    return Array.isArray(l) ? l.filter((c) => c in MANQUES) : DEFAUTS.qualification_obligatoires;
  }
  function controlerQualification(q, config) {
    const e = {};
    for (const c of obligatoires(config)) {
      if (c === "commentaire" && !(q.usages || []).includes("Newsletter")) continue; // exigé pour la newsletter seulement
      const v = q[c];
      if (Array.isArray(v) ? !v.length : !String(v || "").trim()) e[c] = MANQUES[c];
    }
    return e;
  }

  /* ---------- Actions Grist ---------- */
  const F = COLONNES.fiche;
  // Titre saisi : gardé par n8n ; « Sans titre (site) » : remplacé par celui de la page à la lecture (W1a)
  // La question est facultative ; une question écrite sans cocher la case vaut demande
  const demandeConfirmation = (saisie) => !!saisie.confirmation || !!String(saisie.question || "").trim();
  function actionSignalement(saisie) {
    return ["AddRecord", TABLES.fiches, null, {
      [F.titre]: String(saisie.titre || "").trim() || `Sans titre (${siteDuLien(saisie.lien)})`, [F.lien]: saisie.lien.trim(),
      [F.source]: Number(saisie.source) || 0, [F.commentaire]: String(saisie.commentaire || "").trim(),
      [F.usagesPressentis]: versListe(saisie.usagesPressentis || []), [F.axePressenti]: Number(saisie.axePressenti) || 0,
      [F.extrait]: String(saisie.extrait || "").trim(), [F.voie]: "Formulaire", [F.statut]: VALEURS.statuts.aQualifier,
      ...(demandeConfirmation(saisie) ? { [F.confirmationDemandee]: true, [F.questionConfirmation]: String(saisie.question || "").trim() } : {}),
    }];
  }
  // Nouvelle source : relevée par n8n seulement si l'animateur l'a demandé ; W2 cherche alors comment la lire
  const actionNouvelleSource = (saisie) => {
    const S = COLONNES.source;
    return ["AddRecord", TABLES.sources, null, { [S.nom]: saisie.nomSource.trim(), [S.site]: new URL(saisie.lien.trim()).origin + "/", [S.rythme]: "Quotidien", [S.licence]: "À vérifier", [S.active]: !!saisie.relever }];
  };
  function champsQualification(q) {
    return {
      [F.resume]: q.resume.trim(), [F.axe]: Number(q.axe) || 0, [F.nature]: q.nature, [F.tags]: versListe((q.tags || []).map(Number)),
      [F.publics]: versListe(q.publics || []), [F.interet]: q.interet, [F.usages]: versListe(q.usages || []), [F.droits]: q.droits,
      [F.diffusion]: q.diffusion, [F.commentaire]: String(q.commentaire || "").trim(),
    };
  }
  // retenir : statut Retenu ; enregistrer : mêmes champs, statut inchangé (correction d'une fiche déjà retenue)
  // issue : ce que devient la proposition d'Albert (« Validée », « Rejetée »), vide s'il n'y en avait pas
  const actionQualification = (ficheId, q, retenir, issue) =>
    ["UpdateRecord", TABLES.fiches, ficheId, { ...champsQualification(q), ...(retenir ? { [F.statut]: VALEURS.statuts.retenu, [F.motifRejet]: "" } : {}), ...(issue ? { [F.iaStatut]: issue } : {}) }];
  const actionRejet = (ficheId, motif, issue) => ["UpdateRecord", TABLES.fiches, ficheId,
    { [F.statut]: VALEURS.statuts.rejete, [F.motifRejet]: motif, ...(issue ? { [F.iaStatut]: issue } : {}) }];
  // Bloc « Intérêt faible » : garder une fiche la remonte en intérêt moyen ; les autres sont rejetées ensemble
  const actionGarder = (ficheId) => ["UpdateRecord", TABLES.fiches, ficheId, { [F.interet]: VALEURS.interets[1] }];
  const actionEcarter = (fiches) => ["BulkUpdateRecord", TABLES.fiches, fiches.map((f) => f.id), {
    [F.statut]: fiches.map(() => VALEURS.statuts.rejete), [F.motifRejet]: fiches.map(() => "Sans intérêt") }];
  // Validée si l'agent a repris quelque chose de la proposition, même corrigé ensuite ; q absent : fiche rejetée
  function issueProposition(fiche, q, reprise) {
    if (!fiche.ia) return "";
    const pareil = (a, b) => !!a && normaliserTexte(a) === normaliserTexte(b);
    return q && (reprise || pareil(fiche.ia.resume, q.resume) || (fiche.ia.axe && fiche.ia.axe === Number(q.axe))) ? "Validée" : "Rejetée";
  }
  const actionDemanderIa = (ficheId) => ["UpdateRecord", TABLES.fiches, ficheId, { [F.iaStatut]: "Demandée" }];
  // Seul l'extrait est connu : redemander sans relire la page redonnerait la même réponse
  const pageARelire = (f) => !!f.lien && !["Page", "Agent"].includes(f.origineTexte);
  const actionRedemanderIa = (f) => ["UpdateRecord", TABLES.fiches, f.id, { [F.iaStatut]: "Demandée", ...(pageARelire(f) ? { [F.aTraiter]: true } : {}) }];
  // Texte collé ou tiré d'un PDF par un agent : une seule ligne de Textes par fiche, puis Albert repasse
  function actionsTexteFourni(fiche, texte, ligneTexte, preparerIa) {
    const champs = { Texte: texte, Origine: "Agent", Lu_le: Math.floor(Date.now() / 1000), Article_payant: false };
    return [ligneTexte ? ["UpdateRecord", TABLES.textes, ligneTexte, champs] : ["AddRecord", TABLES.textes, null, { Fiche: fiche.id, ...champs }],
      ...(preparerIa ? [actionDemanderIa(fiche.id)] : [])];
  }
  // Correction d'une rubrique au crayon : { titre, datePublication, typeMedia, extrait, resume, commentaire }, sans toucher au statut
  const actionCorrection = (ficheId, champs) => ["UpdateRecord", TABLES.fiches, ficheId, Object.fromEntries(Object.entries(champs).map(([cle, v]) => [F[cle], v]))];
  const actionCorrectionTexte = (ligneTexte, texte) => ["UpdateRecord", TABLES.textes, ligneTexte, { Texte: texte, Origine: "Agent" }];
  // demander confirmation : la qualification déjà saisie est gardée, pour que le référent n'ait qu'à la relire ; statut inchangé
  const actionConfirmation = (ficheId, q, question) => ["UpdateRecord", TABLES.fiches, ficheId,
    { ...champsQualification(q), [F.confirmationDemandee]: true, [F.questionConfirmation]: String(question || "").trim() }];
  const actionAnnulerConfirmation = (ficheId) => ["UpdateRecord", TABLES.fiches, ficheId, { [F.confirmationDemandee]: false, [F.questionConfirmation]: "" }];
  const actionRelance = (ficheId) => ["UpdateRecord", TABLES.fiches, ficheId, { [F.aTraiter]: true }];
  // lecture de l'agent : création à la première action, mise à jour ensuite ; Agent, Agent_email et Lu_le se remplissent seuls
  function actionLecture(fiche, champs) {
    const L = COLONNES.lecture;
    const valeurs = {};
    for (const [cle, v] of Object.entries(champs)) valeurs[L[cle]] = v;
    return fiche.lecture ? ["UpdateRecord", TABLES.lectures, fiche.lecture.id, valeurs] : ["AddRecord", TABLES.lectures, null, { [L.fiche]: fiche.id, ...valeurs }];
  }
  const actionSujets = (agentId, axes) => ["UpdateRecord", TABLES.agents, agentId, { Axes_suivis: versListe(axes.map(Number)) }];

  const api = {
    COLONNES, TABLES, VALEURS, lignes, liste, versListe, normaliserTexte, normaliserLien, lireConfig, emailConnecte, preparer, droits,
    fichesAffichees, blocs, actionGarder, actionEcarter, texteAffichable, nettoyerTexte, articlesCites, debutDuTexte, controlerSignalement, controlerQualification, obligatoires, actionSignalement, demandeConfirmation, actionQualification,
    actionRejet, actionLecture, nonLues, actionsPremierReperes, actionsToutLu, actionSujets, actionRelance, actionConfirmation, actionAnnulerConfirmation, confirmationsPourMoi, confirmationsEnAttente, attendConfirmation,
    siteDuLien, sourcesDuLien, actionNouvelleSource, trouverTag, aDecider, actionRetirerTheme, aDemandeConfirmation, issueProposition, actionDemanderIa, pageARelire, actionRedemanderIa, actionsTexteFourni,
    avecCites, lireCites, actionCorrection, actionCorrectionTexte,
  };
  racine.LiseuseMoteur = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
