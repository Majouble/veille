/* =====================================================================
   Veille — liseuse : affichage et gestes de l'agent
   ---------------------------------------------------------------------
   Lire le fil des fiches, ouvrir une fiche et son texte intégral, signaler une lecture, qualifier (référents et
   animateur), régler ses sujets. Les règles sont dans liseuse-moteur.js ; les droits réels, dans les règles d'accès
   de Grist (la liseuse ne fait que masquer les gestes impossibles).
   Lectures : Donnees.lire à l'ouverture et à chaque changement signalé par Grist ; texte intégral et Liens_vus par
   l'API REST de Grist avec le jeton d'accès du widget (jamais écrit dans la page). Écritures : Donnees.ecrire.

   Définit : rien de global (état dans etatLiseuse).
   Utilise : Outils (esc, $, dates, stockage), Donnees, LiseuseMoteur, LecturePdf, grist (API des widgets).
   ===================================================================== */
(function () {
  "use strict";

  const ANALYSE = "Notre analyse"; // libellé de la colonne Commentaire_analyste, partout dans la liseuse
  const AIDE_ANALYSE = "(ce que cela change pour nos publics)";
  const VERSION = "0.1.0-alpha.23 (24/12/2026)";
  const M = window.LiseuseMoteur;
  const { esc, $, dates, stockage } = window.Outils;
  const S = M.VALEURS.statuts;
  const CLE_PREFERENCES = "veille-liseuse";

  const etatLiseuse = {
    modele: null,
    onglet: null,
    filtres: { recherche: "", sujets: "", favoris: "", nonLues: "", axe: "", source: "", interet: "", nature: "", tag: "", public: "", typeSource: "", periode: null },
    blocsOuverts: {}, // À qualifier : blocs dépliés ou repliés par la personne
    lotsBlocs: {}, // combien de cartes montrées dans chaque bloc
    ecartees: null, // { fiches, ids, minuteur } : rejet groupé, écrit après le délai laissé pour annuler
    gardees: new Set(), // filtre « Non lues » : fiches lues depuis qu'il est mis, gardées dans la liste
    reperesDemandes: false, // point de départ des non lues : écrit une seule fois par ouverture de la page
    toutLu: null, // { annuler, minuteur } : « Tout marquer comme lu », annulable pendant quelques secondes
    affichees: [], // fiches du fil, dans l'ordre
    nbAffichees: 0, // combien sont déjà dans la page (défilement continu)
    ouverte: 0, // fiche ouverte
    editions: new Set(), // rubriques ouvertes au crayon : la fiche n'est pas redessinée non plus
    saisie: false, // une saisie est en cours dans la fiche ouverte : ne pas la redessiner
    jeton: null, // { token, baseUrl, le }
    minuteur: null,
    texte: null, // { id, brut, origine } : texte déjà lu, repris sans attente quand la fiche se redessine
    reprise: 0, // fiche dont l'agent a repris les propositions d'Albert
    texteDeplie: 0, // fiche dont le texte complet est déplié
    email: null, // promesse de l'adresse de la personne connectée, quand il a fallu la demander à Grist
  };

  /* ---------- Messages ---------- */
  let minuteurMessage = null;
  function message(texte, erreur) {
    const zone = $("message");
    zone.textContent = texte;
    zone.className = "message" + (erreur ? " erreur" : "");
    zone.hidden = false;
    clearTimeout(minuteurMessage);
    minuteurMessage = setTimeout(() => (zone.hidden = true), erreur ? 9000 : 5000);
  }

  /* ---------- API REST de Grist avec le jeton du widget (texte intégral, Liens_vus) ---------- */
  async function jeton() {
    const j = etatLiseuse.jeton;
    if (j && Date.now() - j.le < 60000) return j;
    const reponse = await grist.docApi.getAccessToken({ readOnly: true });
    etatLiseuse.jeton = { token: reponse.token, baseUrl: reponse.baseUrl, le: Date.now() };
    return etatLiseuse.jeton;
  }
  async function lireEnregistrements(table, filtre) {
    const j = await jeton();
    const adresse = `${j.baseUrl}/tables/${table}/records?filter=${encodeURIComponent(JSON.stringify(filtre))}&auth=${encodeURIComponent(j.token)}`;
    const reponse = await fetch(adresse);
    if (!reponse.ok) throw new Error(`lecture de ${table} refusée (${reponse.status})`);
    return (await reponse.json()).records || [];
  }

  /* ---------- Écriture ---------- */
  async function ecrire(actions, texteReussite) {
    try {
      const resultat = await Donnees.ecrire(actions);
      if (texteReussite) message(texteReussite);
      planifierRechargement(300);
      return resultat;
    } catch (erreur) {
      console.error(erreur);
      message("Enregistrement refusé par Grist : " + (erreur.message || erreur), true);
      return null;
    }
  }

  /* ---------- Personne connectée ---------- */
  // Aucune lecture encore et plusieurs personnes visibles : Grist inscrit lui-même l'adresse sur une ligne de Lectures vide,
  // relue puis supprimée aussitôt. Rend "" si l'écriture est refusée (compte hors de l'équipe).
  async function demanderEmail() {
    try {
      const { retValues } = await Donnees.ecrire([["AddRecord", M.TABLES.lectures, null, {}]]);
      try {
        const ligne = M.lignes(await Donnees.lire(M.TABLES.lectures)).find((l) => l.id === retValues[0]);
        return (ligne && ligne[M.COLONNES.lecture.agentEmail]) || "";
      } finally {
        await Donnees.ecrire([["RemoveRecord", M.TABLES.lectures, retValues[0]]]);
      }
    } catch (erreur) {
      console.warn("Personne connectée non reconnue", erreur);
      return "";
    }
  }

  /* ---------- Chargement ---------- */
  async function charger() {
    const T = M.TABLES;
    const [fiches, lectures, utilisateurs, axes, tags, sources, config] = await Promise.all(
      [T.fiches, T.lectures, T.utilisateurs, T.axes, T.tags, T.sources, T.config].map((t) => Donnees.lireSiPresente(t)),
    );
    if (!fiches) return afficherAbsence("La table Fiches_veille est illisible : le document n'est pas installé, ou vous n'y avez pas accès.");
    let email = M.emailConnecte(utilisateurs, lectures);
    if (!email && M.lignes(utilisateurs).length > 1) email = await (etatLiseuse.email = etatLiseuse.email || demanderEmail());
    etatLiseuse.modele = M.preparer({ fiches, lectures, utilisateurs, axes, tags, sources, config, email });
    const u = etatLiseuse.modele.utilisateur;
    if (!u) return afficherAbsence("Votre compte n'est pas inscrit dans l'équipe de veille. Demandez à l'animateur de vous ajouter.");
    if (etatLiseuse.onglet === null) premiereOuverture();
    poserReperes();
    $("bouton-signaler").hidden = !M.droits(u, null).signaler;
    rendreFiltres();
    rendreOnglets();
    rendreFil(false);
    const ouverte = etatLiseuse.modele.parFiche.get(etatLiseuse.ouverte);
    if (ouverte && !etatLiseuse.saisie && !etatLiseuse.editions.size) rendreDetail(ouverte);
  }
  // Première ouverture par cette personne : son point de départ est écrit sans rien lui demander. Un refus de Grist
  // (« Voir en tant que… ») ne gêne pas la lecture : le même délai est alors calculé à chaque ouverture.
  function poserReperes() {
    const actions = M.actionsPremierReperes(etatLiseuse.modele);
    if (!actions.length || etatLiseuse.reperesDemandes) return;
    etatLiseuse.reperesDemandes = true;
    Donnees.ecrire(actions).then(() => planifierRechargement(300), (erreur) => console.warn("Point de départ des non lues non enregistré", erreur));
  }
  function planifierRechargement(delai = 800) {
    clearTimeout(etatLiseuse.minuteur);
    etatLiseuse.minuteur = setTimeout(() => charger().catch((e) => { console.error(e); message("Lecture du document impossible : " + e.message, true); }), delai);
  }
  function afficherAbsence(texte) {
    $("cartes").innerHTML = `<li class="vide">${esc(texte)}</li>`;
    $("pied-fil").textContent = "";
  }
  function premiereOuverture() {
    const m = etatLiseuse.modele;
    const pref = stockage.lireJSON(CLE_PREFERENCES, {}) || {};
    for (const [cle, v] of Object.entries(pref.filtres || {})) if (cle in etatLiseuse.filtres) etatLiseuse.filtres[cle] = v;
    if (etatLiseuse.filtres.periode === null) etatLiseuse.filtres.periode = String(m.config.liseuse.periode_jours);
    if (["sujets", "favoris"].includes(pref.onglet)) etatLiseuse.filtres[pref.onglet] = "1"; // onglets d'avant l'alpha.18, devenus des filtres du fonds
    const onglets = ongletsDisponibles().map((o) => o.cle);
    etatLiseuse.onglet = onglets.includes(pref.onglet) ? pref.onglet : pref.onglet ? "fonds" : onglets[0];
  }
  const memoriser = () => stockage.ecrireJSON(CLE_PREFERENCES, { onglet: etatLiseuse.onglet, filtres: { ...etatLiseuse.filtres, recherche: "", nonLues: "" } });

  /* ---------- Onglets et filtres ---------- */
  function ongletsDisponibles() {
    const u = etatLiseuse.modele.utilisateur;
    return [...(M.droits(u, null).fileAQualifier ? [{ cle: "qualifier", libelle: "À qualifier" }] : []), { cle: "fonds", libelle: "Tout le fonds" }];
  }
  function rendreOnglets() {
    const m = etatLiseuse.modele;
    const enAttente = M.fichesAffichees(m, { onglet: "qualifier", periode: 0 }).length - (etatLiseuse.ecartees ? etatLiseuse.ecartees.fiches.length : 0);
    const confirmations = M.confirmationsPourMoi(m).length;
    const enCours = M.confirmationsEnAttente(m).length;
    const precisions = [confirmations ? `${confirmations} à confirmer` : "", enCours ? `${enCours} en attente de confirmation` : ""].filter(Boolean).join(" et ");
    $("onglets").innerHTML = ongletsDisponibles().map((o) =>
      `<button type="button" role="tab" data-onglet="${o.cle}" aria-selected="${o.cle === etatLiseuse.onglet}">${esc(o.libelle)}${
        o.cle === "qualifier" ? `<span class="nombre">(${enAttente}${precisions ? `, dont ${precisions}` : ""})</span>` : ""}${pastilleNonLues(nonLuesDe(o.cle).length)}</button>`).join("");
    montrerOnglet();
  }
  const nonLuesDe = (onglet) => M.nonLues(etatLiseuse.modele, onglet).filter((f) => !(etatLiseuse.ecartees && etatLiseuse.ecartees.ids.has(f.id)));
  const pastilleNonLues = (n) => (n ? ` <span class="pastille">${n} non lue${n > 1 ? "s" : ""}</span>` : "");
  function montrerOnglet() { // téléphone : l'onglet choisi peut être hors de l'écran
    const b = $("onglets").querySelector('[aria-selected="true"]');
    if (b) $("onglets").scrollLeft = b.offsetLeft - $("onglets").offsetLeft - 16;
  }
  function options(liste, valeur, tous) {
    return `<option value="">${esc(tous)}</option>` + liste.map(([v, libelle]) =>
      `<option value="${esc(v)}"${String(v) === String(valeur) ? " selected" : ""}>${esc(libelle)}</option>`).join("");
  }
  function rendreFiltres() {
    const m = etatLiseuse.modele;
    const f = etatLiseuse.filtres;
    const file = etatLiseuse.onglet === "qualifier"; // nature, tags et publics se choisissent en qualifiant
    const typesSource = [...new Set([...m.sources.values()].map((s) => s.typeSource).filter(Boolean))].sort();
    const champ = (cle, libelle, html) => `<label><span class="lecteur-ecran">${libelle}</span><select data-filtre="${cle}" aria-label="${libelle}">${html}</select></label>`;
    $("filtres").innerHTML = [
      champ("axe", "Axe", options(m.axes.filter((a) => a.actif).map((a) => [a.id, a.nom]), f.axe, "Tous les axes")),
      champ("source", "Source", options([...m.sources.values()].filter((x) => x.nom).sort((a, b) => a.nom.localeCompare(b.nom, "fr")).map((x) => [x.id, x.nom]), f.source, "Toutes les sources")),
      champ("interet", "Intérêt", options([[3, "Intérêt fort"], [2, "Intérêt moyen"], [1, "Intérêt faible"]], f.interet, "Tous les intérêts")),
      ...(file ? [] : [champ("nature", "Nature", options(m.config.natures.map((n) => [n, n]), f.nature, "Toutes les natures")),
      champ("tag", "Tag", options(m.tags.filter((g) => g.statut === "Validé").map((g) => [g.id, g.libelle]), f.tag, "Tous les tags")),
      champ("public", "Public", options(m.config.publics.map((p) => [p, p]), f.public, "Tous les publics"))]),
      champ("typeSource", "Type de source", options(typesSource.map((t) => [t, t]), f.typeSource, "Tous les types de source")),
      champ("periode", "Période", M.VALEURS.periodes.map((p) => `<option value="${p.jours}"${String(p.jours) === String(f.periode) ? " selected" : ""}>${esc(p.libelle)}</option>`).join("")),
    ].join("");
  }

  // Filtres à portée de main, cumulables : « Non lues » dans les deux onglets, les deux autres dans le fonds
  function rendreRapides() {
    const { onglet, filtres } = etatLiseuse;
    const n = nonLuesDe(onglet).length;
    const boutons = [...(n || filtres.nonLues ? [["nonLues", "Non lues"]] : []), ...(onglet === "fonds" ? [["sujets", "Mes sujets"], ["favoris", "Favoris"]] : [])];
    $("rapides").hidden = !boutons.length;
    $("rapides").innerHTML = boutons.map(([cle, libelle]) =>
      `<button type="button" data-rapide="${cle}" aria-pressed="${!!filtres[cle]}">${libelle}</button>`).join("")
      + (n ? `<button type="button" class="lien" data-tout-lu>Tout marquer comme lu</button>` : "");
  }
  /* ---------- Tout marquer comme lu : tout l'onglet, quels que soient les filtres ---------- */
  async function toutMarquerLu() {
    const fiches = nonLuesDe(etatLiseuse.onglet);
    const { faire, annuler } = M.actionsToutLu(etatLiseuse.modele, fiches, Math.floor(Date.now() / 1000));
    if (!faire.length) return message("Votre point de départ n'est pas encore enregistré : réessayez dans un instant.", true);
    if (!(await ecrire(faire))) return;
    if (etatLiseuse.toutLu) clearTimeout(etatLiseuse.toutLu.minuteur);
    etatLiseuse.toutLu = { annuler, minuteur: setTimeout(fermerAnnulerLu, DELAI_ANNULER) };
    $("annuler-lu").querySelector("span").textContent = `${fiches.length} ${fiches.length > 1 ? "fiches marquées comme lues" : "fiche marquée comme lue"}.`;
    $("message").hidden = true;
    $("annuler-lu").hidden = false;
  }
  function fermerAnnulerLu() {
    clearTimeout(etatLiseuse.toutLu.minuteur);
    etatLiseuse.toutLu = null;
    $("annuler-lu").hidden = true;
  }
  function annulerToutLu() {
    const { annuler } = etatLiseuse.toutLu;
    fermerAnnulerLu();
    ecrire(annuler, "Les fiches sont de nouveau non lues.");
  }
  function compterFiltres() {
    const n = Object.entries(etatLiseuse.filtres).filter(([k, v]) => !["recherche", "periode", "sujets", "favoris", "nonLues", ...(etatLiseuse.onglet === "qualifier" ? ["nature", "tag", "public"] : [])].includes(k) && v).length;
    const periode = M.VALEURS.periodes.find((p) => String(p.jours) === String(etatLiseuse.filtres.periode));
    $("bouton-filtres").textContent = `Filtres${n ? ` (${n})` : ""}${periode ? " · " + periode.libelle : ""}`;
    $("bouton-filtres").classList.toggle("actif", n > 0);
  }

  /* ---------- Fil de cartes, en défilement continu ---------- */
  function dateFiche(f) {
    if (f.datePublication) return new Date(f.datePublication * 1000).toLocaleDateString("fr-FR", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
    return f.collecteLe ? dates.date(f.collecteLe, { day: "numeric", month: "short", year: "numeric" }) : "";
  }
  // Une couleur par axe, selon son rang dans la table Axes (huit teintes, puis on recommence) ; le nom reste toujours écrit
  function classeAxe(f) {
    const rang = etatLiseuse.modele.axes.findIndex((a) => a.id === (f.axe || f.axeRange));
    return rang < 0 ? "axe-aucun" : "axe-" + (rang % 8);
  }
  function pucesFiche(f) {
    const p = [];
    if (f.statut === S.aQualifier) {
      const u = etatLiseuse.modele.utilisateur;
      if (!f.confirmation) { if (etatLiseuse.onglet !== "qualifier") p.push('<span class="puce attente">À qualifier</span>'); }
      else if (M.aDemandeConfirmation(u, f)) p.push('<span class="puce en-cours">Votre demande de confirmation est en cours</span>');
      else if (M.attendConfirmation(u, f)) p.push('<span class="puce en-cours">En attente de confirmation</span>');
      else if (etatLiseuse.onglet !== "qualifier") p.push('<span class="puce confirmation">À confirmer par vous</span>');
      if (f.nomAxe) p.push(`<span class="puce axe pressenti ${classeAxe(f)}">${f.axeParIa ? "Axe proposé par Albert" : "Axe pressenti"} : ${esc(f.nomAxe)}</span>`);
    } else {
      if (f.statut === S.retenu) p.push('<span class="puce retenue">Retenue</span>');
      if (f.nomAxe) p.push(`<span class="puce axe ${classeAxe(f)}">${esc(f.nomAxe)}</span>`);
      if (f.interet === M.VALEURS.interets[2]) p.push('<span class="puce fort">★ Intérêt fort</span>');
      if (f.nature) p.push(`<span class="puce grise">${esc(f.nature)}</span>`);
      if (f.statut === S.archive) p.push('<span class="puce grise">Archivée</span>');
    }
    if (f.doublonDe) p.push('<span class="puce attente">Doublon</span>');
    else if (f.procheDe) p.push('<span class="puce grise">Proche d\'une autre fiche</span>');
    return `<div class="puces">${p.join("")}</div>`;
  }
  function carteHtml(f) {
    const apercu = f.resume || (f.ia && f.ia.resume) || f.extrait || f.commentaire;
    const classes = ["carte", classeAxe(f), f.confirmation ? (M.attendConfirmation(etatLiseuse.modele.utilisateur, f) ? "en-cours" : "a-confirmer") : "", f.nonLue ? "non-lue" : "", f.id === etatLiseuse.ouverte ? "ouverte" : ""].filter(Boolean).join(" ");
    return `<li class="${classes}" data-fiche="${f.id}" tabindex="0" aria-label="${esc(f.titre)}${f.nonLue ? ", non lue" : ""}">
      <h3>${esc(f.titre)}</h3>
      <div class="meta">${esc([f.source ? f.source.nom : "", dateFiche(f), f.texteDisponible ? "texte disponible" : ""].filter(Boolean).join(" · "))}</div>
      ${apercu ? `<p class="apercu">${!f.resume && f.ia && f.ia.resume ? "<b>Albert :</b> " : ""}${esc(apercu)}</p>` : ""}
      ${pucesFiche(f)}</li>`;
  }
  function messageVide() {
    const u = etatLiseuse.modele.utilisateur;
    const { sujets, favoris, nonLues, ...autres } = etatLiseuse.filtres;
    const fonds = etatLiseuse.onglet === "fonds";
    if (fonds && sujets && !u.axesSuivis.length) return 'Vous ne suivez encore aucun axe. <button type="button" class="lien" data-geste="sujets">Choisir mes sujets</button>';
    if (Object.entries(autres).some(([k, v]) => k !== "periode" && v)) return 'Aucune fiche ne correspond à ces filtres. <button type="button" class="lien" data-geste="effacer-filtres">Effacer les filtres</button>';
    if (nonLues) return "Aucune fiche non lue.";
    if (!fonds) return "Rien à qualifier. Merci !";
    if (favoris) return sujets ? "Aucun favori sur vos sujets." : "Aucun favori : ajoutez-en depuis une fiche ouverte.";
    return sujets ? "Aucune fiche retenue sur vos sujets pour cette période." : "Aucune fiche retenue pour cette période.";
  }
  function rendreFil(depuisLeDebut) {
    const m = etatLiseuse.modele;
    const lot = m.config.liseuse.lot_cartes || 30;
    etatLiseuse.affichees = M.fichesAffichees(m, { onglet: etatLiseuse.onglet, ...etatLiseuse.filtres, gardees: etatLiseuse.gardees });
    compterFiltres();
    rendreRapides();
    if (etatLiseuse.ecartees) etatLiseuse.affichees = etatLiseuse.affichees.filter((f) => !etatLiseuse.ecartees.ids.has(f.id));
    const enBlocs = etatLiseuse.onglet === "qualifier" && etatLiseuse.affichees.length > 0;
    $("cartes").hidden = enBlocs;
    $("blocs").hidden = !enBlocs;
    if (enBlocs) {
      if (depuisLeDebut) { etatLiseuse.lotsBlocs = {}; $("fil").scrollTop = 0; }
      $("cartes").innerHTML = "";
      etatLiseuse.nbAffichees = etatLiseuse.affichees.length;
      rendreBlocs(lot);
      rendreADecider();
      return rendrePied();
    }
    $("blocs").innerHTML = "";
    etatLiseuse.nbAffichees = Math.min(etatLiseuse.affichees.length, Math.max(lot, depuisLeDebut ? 0 : etatLiseuse.nbAffichees));
    if (depuisLeDebut) { etatLiseuse.nbAffichees = Math.min(lot, etatLiseuse.affichees.length); $("fil").scrollTop = 0; }
    $("cartes").innerHTML = etatLiseuse.affichees.length
      ? etatLiseuse.affichees.slice(0, etatLiseuse.nbAffichees).map(carteHtml).join("")
      : `<li class="vide">${messageVide()}</li>`;
    rendreADecider();
    rendrePied();
    requestAnimationFrame(remplirSiVisible);
  }
  // Un seul bouton : « Tout replier » tant qu'un bloc est ouvert, sinon « Tout déplier »
  const detailsBlocs = () => [...$("blocs").querySelectorAll(".bloc")];
  function nommerReplier() {
    const bouton = $("blocs").querySelector("[data-replier]");
    if (bouton) bouton.textContent = detailsBlocs().some((b) => b.open) ? "Tout replier" : "Tout déplier";
  }
  function toutReplier() {
    const ouvrir = !detailsBlocs().some((b) => b.open);
    detailsBlocs().forEach((b) => { b.open = ouvrir; etatLiseuse.blocsOuverts[b.dataset.bloc] = ouvrir; });
    nommerReplier();
  }
  // À qualifier : un bloc par urgence. « Intérêt faible » est replié, en liste serrée, et s'écarte en une fois.
  function rendreBlocs(lot) {
    const blocs = M.blocs(etatLiseuse.modele, etatLiseuse.affichees);
    const utiles = blocs.some((b) => ["fort", "moyen"].includes(b.cle));
    $("blocs").innerHTML = (blocs.length > 1 ? '<p class="replier"><button type="button" class="lien" data-replier></button></p>' : "") + blocs.map((b) => {
      const defaut = !["faible", "attente"].includes(b.cle) && (b.cle !== "sansavis" || !utiles);
      const ouvert = b.cle in etatLiseuse.blocsOuverts ? etatLiseuse.blocsOuverts[b.cle] : defaut;
      const n = b.fiches.length;
      const montrees = Math.min(n, etatLiseuse.lotsBlocs[b.cle] || lot);
      return `<details class="bloc bloc-${b.cle}" data-bloc="${b.cle}"${ouvert ? " open" : ""}>
        <summary>${esc(b.titre)} <span class="nombre">${n}</span></summary>
        ${b.cle === "faible" ? blocFaible(b.fiches) : `${b.cle === "sansavis" ? `<p class="consigne">${iaActive() ? "Albert ne les a pas encore vues, ou n'a eu que leur titre." : "La préqualification par Albert est arrêtée."}</p>` : ""}
          <ol class="cartes">${b.fiches.slice(0, montrees).map(carteHtml).join("")}</ol>
          ${montrees < n ? `<button type="button" class="suite" data-suite="${b.cle}">Afficher la suite (${n - montrees})</button>` : ""}`}
      </details>`;
    }).join("");
    nommerReplier();
  }
  // Toutes les lignes sont montrées : on n'écarte que ce que l'on a pu voir
  function blocFaible(fiches) {
    const n = fiches.length;
    return `<p class="consigne">Albert juge ces articles éloignés de vos métiers. Parcourez les titres, gardez ce qui compte, puis écartez le reste.</p>
      <ol class="lignes">${fiches.map(ligneFaible).join("")}</ol>
      <div class="ecarter"><button type="button" class="rejeter" data-ecarter>${n > 1 ? `Écarter ces ${n} fiches` : "Écarter cette fiche"}</button></div>`;
  }
  function ligneFaible(f) {
    const raison = (f.ia && f.ia.resume) || f.extrait;
    return `<li class="ligne${f.nonLue ? " non-lue" : ""}${f.id === etatLiseuse.ouverte ? " ouverte" : ""}">
      <button type="button" class="titre" data-fiche="${f.id}"><strong>${esc(f.titre)}</strong>${f.nonLue ? '<span class="lecteur-ecran">, non lue</span>' : ""}<span class="meta">${esc([f.source ? f.source.nom : "", dateFiche(f)].filter(Boolean).join(" · "))}</span>${raison ? `<span class="raison">${esc(raison)}</span>` : ""}</button>
      <button type="button" class="garder" data-garder="${f.id}" aria-label="Garder : ${esc(f.titre)}">Garder</button></li>`;
  }
  // Une fiche rejetée devient illisible pour un contributeur : on laisse donc le temps d'annuler AVANT d'écrire
  const DELAI_ANNULER = 8000;
  function ecarter() {
    const faible = M.blocs(etatLiseuse.modele, etatLiseuse.affichees).find((b) => b.cle === "faible");
    if (!faible || etatLiseuse.ecartees) return;
    const { fiches } = faible;
    if (fiches.some((f) => f.id === etatLiseuse.ouverte)) fermer();
    etatLiseuse.ecartees = { fiches, ids: new Set(fiches.map((f) => f.id)), minuteur: setTimeout(confirmerEcart, DELAI_ANNULER) };
    $("annuler-ecart").querySelector("span").textContent = `${fiches.length} ${fiches.length > 1 ? "fiches écartées" : "fiche écartée"}.`;
    $("message").hidden = true;
    $("annuler-ecart").hidden = false;
    rendreOnglets();
    rendreFil(false);
  }
  async function confirmerEcart() {
    const { fiches } = etatLiseuse.ecartees;
    $("annuler-ecart").hidden = true;
    const r = await ecrire([M.actionEcarter(fiches)]);
    if (r) for (const f of fiches) f.statut = S.rejete;
    etatLiseuse.ecartees = null;
    rendreOnglets();
    rendreFil(false);
  }
  function annulerEcart() {
    clearTimeout(etatLiseuse.ecartees.minuteur);
    etatLiseuse.ecartees = null;
    $("annuler-ecart").hidden = true;
    rendreOnglets();
    rendreFil(false);
    message("Rien n'a été écarté.");
  }
  // Animateur, onglet « À qualifier » : ce qui manque aux listes d'axes et de tags
  function rendreADecider() {
    const { themes, tags } = M.aDecider(etatLiseuse.modele);
    const bloc = $("a-decider");
    bloc.hidden = etatLiseuse.onglet !== "qualifier" || !(themes.length + tags.length);
    if (bloc.hidden) return;
    const nombre = (n, un, plusieurs) => (n ? `${n} ${n > 1 ? plusieurs : un}` : "");
    bloc.innerHTML = `<summary>À décider : ${[nombre(themes.length, "thème sans axe", "thèmes sans axe"), nombre(tags.length, "tag proposé", "tags proposés")].filter(Boolean).join(", ")}</summary>
      ${themes.length ? `<h4>Thèmes sans axe, signalés par Albert</h4><p class="meta">S'il revient souvent, un thème peut justifier un nouvel axe, à créer dans la table Axes.</p>
      ${themes.map((t, i) => `<details><summary>${esc(t.theme)} (${nombre(t.fiches.length, "fiche", "fiches")})</summary>
        <ul>${t.fiches.map((f) => `<li><button type="button" class="lien" data-fiche="${f.id}">${esc(f.titre)}</button></li>`).join("")}</ul>
        <button type="button" class="lien" data-retirer-theme="${i}">Retirer ce thème</button></details>`).join("")}` : ""}
      ${tags.length ? `<h4>Tags proposés</h4><p class="meta">Dans la table Tags, passez leur statut à « Validé » ou « Abandonné » (avec Remplace_par pour une fusion).</p>
      <ul>${tags.map((g) => `<li>${esc(g.libelle)}</li>`).join("")}</ul>` : ""}`;
  }
  // défilement continu : un nouveau lot dès que le bas de la liste approche (à 400 px près)
  function remplirSiVisible() {
    const fil = $("fil");
    if (etatLiseuse.nbAffichees < etatLiseuse.affichees.length && fil.scrollHeight - fil.scrollTop - fil.clientHeight < 400) ajouterLot();
  }
  function rendrePied() {
    const total = etatLiseuse.affichees.length;
    $("pied-fil").textContent = !total ? "" : etatLiseuse.nbAffichees < total
      ? `${etatLiseuse.nbAffichees} fiches sur ${total} · les suivantes s'affichent en descendant`
      : `${total} fiche${total > 1 ? "s" : ""}, toutes affichées`;
  }
  function ajouterLot() {
    const lot = etatLiseuse.modele.config.liseuse.lot_cartes || 30;
    const debut = etatLiseuse.nbAffichees;
    if (debut >= etatLiseuse.affichees.length) return;
    etatLiseuse.nbAffichees = Math.min(etatLiseuse.affichees.length, debut + lot);
    $("cartes").insertAdjacentHTML("beforeend", etatLiseuse.affichees.slice(debut, etatLiseuse.nbAffichees).map(carteHtml).join(""));
    rendrePied();
    requestAnimationFrame(remplirSiVisible);
  }

  /* ---------- Fiche ouverte ---------- */
  async function ouvrir(id) {
    const f = etatLiseuse.modele.parFiche.get(id);
    if (!f || f.statut === S.rejete) return message("Cette fiche n'est pas visible dans la liseuse (rejetée, ou réservée à un autre bureau).", true);
    etatLiseuse.ouverte = id;
    etatLiseuse.saisie = false;
    etatLiseuse.editions.clear();
    etatLiseuse.reprise = 0;
    document.querySelectorAll(".carte.ouverte, .ligne.ouverte").forEach((c) => c.classList.remove("ouverte"));
    const ligne = document.querySelector(`.ligne [data-fiche="${id}"]`);
    if (ligne) ligne.parentNode.classList.add("ouverte");
    const carte = document.querySelector(`.carte[data-fiche="${id}"]`);
    if (carte) carte.classList.add("ouverte");
    rendreDetail(f);
    if (!f.lecture || !f.lecture.lu) { // ouvrir une carte la marque « lue »
      const r = await ecrire([M.actionLecture(f, f.lecture ? { luLe: Math.floor(Date.now() / 1000) } : {})]);
      if (!r) return;
      if (f.lecture) f.lecture.lu = true;
      else if (r.retValues) f.lecture = { id: r.retValues[0], lu: true, favori: false, note: "", propose: false };
      if (f.nonLue) etatLiseuse.gardees.add(f.id);
      f.nonLue = false;
      if (carte) carte.classList.remove("non-lue");
      if (ligne) ligne.parentNode.classList.remove("non-lue");
      rendreOnglets();
      rendreRapides();
    }
  }
  function fermer() {
    etatLiseuse.ouverte = 0;
    etatLiseuse.saisie = false;
    etatLiseuse.editions.clear();
    $("detail").hidden = true;
    document.querySelectorAll(".carte.ouverte, .ligne.ouverte").forEach((c) => c.classList.remove("ouverte"));
  }
  function rendreDetail(f) {
    const m = etatLiseuse.modele;
    const d = M.droits(m.utilisateur, f);
    const l = f.lecture || {};
    const zone = $("detail");
    const memeFiche = !zone.hidden && zone.dataset.fiche === String(f.id);
    // redessinée après un geste, la fiche reste où on la lisait (selon la largeur, c'est la fiche ou chaque colonne qui défile)
    const defilants = () => [zone, zone.querySelector(".lecture"), zone.querySelector(".qualification")];
    const hauteurs = defilants().map((e) => (memeFiche && e ? e.scrollTop : 0));
    const retenue = f.statut !== S.aQualifier;
    zone.hidden = false;
    zone.dataset.fiche = f.id;
    zone.innerHTML = `<div class="fiche${d.qualifier ? " avec-qualification" : ""}"><div class="lecture">
      <header class="tete-fiche ${classeAxe(f)}">
        <button type="button" class="retour secondaire" data-geste="fermer">← Retour au fil</button>
        ${pucesFiche(f)}
        <div data-rubrique="titre">${RUBRIQUES.titre.vue(f)}</div>
      </header>
      <div class="actions barre-fiche">
        ${d.qualifier ? `<button type="button" class="vers-qualification" data-geste="aller-qualification">${retenue ? "Voir la qualification" : "Qualifier"} ↓</button>` : ""}
        ${f.lien ? `<a class="bouton principal" href="${esc(f.lien)}" target="_blank" rel="noopener noreferrer">Lire sur le site ↗</a>` : ""}
        <button type="button" data-geste="favori" aria-pressed="${!!l.favori}">${l.favori ? "★ Favori" : "☆ Favori"}</button>
        <button type="button" data-geste="proposer" aria-pressed="${!!l.propose}">Proposer pour la newsletter</button>
        <button type="button" data-geste="non-lue">Remettre en non lue</button>
      </div>
      <div class="corps">
          ${f.pourquoi ? `<section class="encart commentaire"><h3>Ancien « Pourquoi cette lecture »</h3><p>${esc(f.pourquoi)}</p></section>` : ""}
          <div data-rubrique="essentiel">${RUBRIQUES.essentiel.vue(f)}</div>
          <div data-rubrique="extrait">${RUBRIQUES.extrait.vue(f)}</div>
          <div data-rubrique="cites"></div>
          <div data-rubrique="commentaire">${RUBRIQUES.commentaire.vue(f)}</div>
          ${retenue && f.libellesTags.length ? `<p class="meta">Tags : ${esc(f.libellesTags.join(", "))}</p>` : ""}
          ${retenue && f.publics.length ? `<p class="meta">Publics : ${esc(f.publics.join(", "))}</p>` : ""}
          <section><p class="meta" id="etat-texte"></p>
            <details id="texte-complet"${etatLiseuse.texteDeplie === f.id ? " open" : ""} hidden><summary>${["Flux", "Lettre"].includes(f.origineTexte) ? "Texte fourni par la source, la page n'a pas été lue" : "Texte complet récupéré, sans sa mise en page"}</summary><div class="texte" id="texte-integral" data-rubrique="texte"></div></details>
            ${d.relancer ? '<button type="button" class="lien" data-geste="relancer">Récupérer à nouveau le texte</button>' : ""}
            ${d.fournirTexte ? texteFourniHtml(f) : ""}</section>
          <section class="encart note"><h3>Ma note personnelle</h3>
            <textarea id="note" rows="3" aria-label="Ma note personnelle">${esc(l.note || "")}</textarea>
            <div class="actions"><button type="button" data-geste="note">Enregistrer ma note</button></div></section>
      </div></div>
      ${d.qualifier ? qualificationHtml(f) : ""}</div>`;
    defilants().forEach((e, i) => e && (e.scrollTop = hauteurs[i]));
    montrerDemande();
    afficherTexte(f);
  }
  const paragraphes = (texte) => String(texte).split(/\n+/).filter((l) => l.trim()).map((l) => `<p>${esc(l)}</p>`).join("");
  const RESERVES = {
    "Début du texte": "Faite sur le début du document seulement, car il est très long.",
    Extrait: "Faite sur l'extrait seulement : le texte complet manque.",
  };
  // Texte que n8n n'a pas pu lire : l'agent le colle ou choisit un PDF, lu sur son poste
  function texteFourniHtml(f) {
    const manque = !f.texteDisponible || (f.ia && ["Extrait", "Titre seul"].includes(f.ia.base));
    return `<details class="repli${manque ? " manque" : ""}" id="texte-fourni"><summary>${manque ? "Texte complet à fournir" : "Remplacer le texte"}</summary><div class="texte">
      <p class="meta">Collez le texte de l'article, ou choisissez un PDF : il est lu sur votre poste, seul son texte est enregistré. Documents publics ou presse uniquement, rien d'interne.</p>
      <textarea id="t-texte" rows="6" aria-label="Texte de l'article"></textarea>
      <div class="actions"><button type="button" class="secondaire" data-geste="choisir-pdf">Choisir un PDF</button><input type="file" id="t-pdf" accept="application/pdf,.pdf" hidden>
        <button type="button" class="principal" data-geste="fournir-texte">Enregistrer le texte</button></div></div></details>`;
  }
  async function lirePdf(fichier) {
    message("Lecture du PDF…");
    try {
      const { texte, pages, coupe } = await LecturePdf.lire(fichier, etatLiseuse.modele.config.extraction.plafond_caracteres);
      if (texte.replace(/\s/g, "").length < 50) return message("Ce PDF ne contient pas de texte lisible : c'est sans doute un document scanné.", true);
      if (!$("t-texte")) return;
      $("t-texte").value = texte;
      etatLiseuse.saisie = true;
      message(`PDF lu (${pages} page${pages > 1 ? "s" : ""}${coupe ? ", texte coupé car trop long" : ""}). Vérifiez le texte, puis enregistrez-le.`);
    } catch (erreur) {
      console.error(erreur);
      message(erreur.name === "PasswordException" ? "Ce PDF est protégé par un mot de passe." : "PDF illisible : " + (erreur.message || erreur), true);
    }
  }
  async function fournirTexte(f) {
    const texte = $("t-texte").value.trim().slice(0, etatLiseuse.modele.config.extraction.plafond_caracteres);
    if (texte.length < 50) { $("t-texte").focus(); return message("Collez d'abord le texte de l'article.", true); }
    let ligne = 0;
    if (f.texteDisponible) {
      try { ligne = ((await lireEnregistrements(M.TABLES.textes, { Fiche: [f.id] }))[0] || {}).id || 0; }
      catch (erreur) { console.error(erreur); return message("Lecture de l'ancien texte impossible : rien n'a été enregistré.", true); }
    }
    const albert = iaActive() && f.statut === S.aQualifier;
    etatLiseuse.saisie = false;
    const r = await ecrire(M.actionsTexteFourni(f, texte, ligne, albert), "Texte enregistré." + (albert ? " Albert préparera ses propositions dans le quart d'heure." : ""));
    if (!r) etatLiseuse.saisie = true;
  }

  /* ---------- Propositions d'Albert (RG-10 à RG-12) ---------- */
  const iaActive = () => !!etatLiseuse.modele.config.traitements.prequalification;
  function propositionsHtml(f) {
    if (f.statut !== S.aQualifier) return "";
    if (f.iaStatut === "Demandée") return `<p class="propositions meta">Albert prépare ses propositions. Il passe tous les quarts d'heure, de 7 h à 21 h.</p>`;
    const redemander = iaActive() ? '<button type="button" class="lien" data-geste="demander-ia">Redemander à Albert</button>' : "";
    if (!f.ia) return iaActive() ? `<p class="propositions meta">Pas encore de proposition d'Albert. ${redemander.replace("Redemander", "Demander")}</p>` : "";
    const titreSeul = f.ia.base === "Titre seul";
    const reprenable = f.ia.axe || f.ia.interet || f.ia.tags.length || f.ia.resume;
    const lignes = [["Axe", f.ia.nomAxe || "aucun de la liste ne correspond" + (f.themeAbsent ? ` ; thème signalé à l'animateur : ${f.themeAbsent}` : "")], ["Intérêt", f.ia.interet], ["Tags", f.ia.libellesTags.join(", ") || "aucun de la liste ne correspond"],
      ["Résumé", f.ia.resume ? "la synthèse affichée avec l'article" : ""]].filter(([, v]) => v);
    return `<div class="propositions"><h4>Propositions d'Albert</h4>
      ${titreSeul ? "<p>Albert n'a eu que le titre : il ne rédige pas de synthèse. Fournissez le texte pour une vraie proposition.</p>" : ""}
      <dl>${lignes.map(([n, v]) => `<dt>${n}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
      ${f.ia.tagsAbsents.length ? `<div class="absents"><strong>Tag absent de la liste</strong>${f.ia.tagsAbsents.map((t) => `<div>« ${esc(t.libelle)} » ${t.propose
        ? '<span class="meta">proposé, en attente de l\'animateur</span>' : `<button type="button" class="secondaire" data-geste="proposer-tag-ia" data-libelle="${esc(t.libelle)}">Proposer</button>`}</div>`).join("")}</div>` : ""}
      <div class="actions">${reprenable ? '<button type="button" data-geste="reprendre-ia">Reprendre ces propositions</button>' : ""}${redemander}</div></div>`;
  }
  // Remplit le formulaire sans rien enregistrer : l'agent corrige, puis retient
  function reprendrePropositions(f) {
    const { ia } = f;
    if (ia.axe && [...$("q-axe").options].some((o) => o.value === String(ia.axe))) $("q-axe").value = String(ia.axe);
    if (ia.interet) $("q-interet").value = ia.interet;
    if (ia.resume) $("q-resume").value = ia.resume;
    document.querySelectorAll('#qualification input[name="tags"]').forEach((c) => { if (ia.tags.includes(Number(c.value))) c.checked = true; });
    etatLiseuse.reprise = f.id;
    etatLiseuse.saisie = true;
    montrerDemande();
    message("Propositions reprises dans le formulaire : corrigez-les si besoin, puis retenez la fiche.");
  }
  // Trace dans Demandes_IA : ce que la proposition est devenue, et la version gardée. Un refus n'empêche pas de qualifier.
  async function suivreProposition(f, issue, resume) {
    if (!issue) return;
    try {
      const demandes = await lireEnregistrements(M.TABLES.demandes, { Fiche: [f.id], Statut: ["Proposée"] });
      const actions = demandes.map((d) => ["UpdateRecord", M.TABLES.demandes, d.id, { Statut: issue, Version_validee: issue === "Validée" ? resume : "" }]);
      if (actions.length) await Donnees.ecrire(actions);
    } catch (erreur) {
      console.warn("Suivi de la proposition d'Albert non enregistré", erreur);
    }
  }

  // L'essentiel, au centre de la fiche : le résumé de l'équipe, sinon la synthèse d'Albert, sinon l'extrait reçu, sinon le début du texte (rempli par afficherTexte)
  function essentielHtml(f) {
    if (f.resume) return `<section class="encart resume essentiel"><h3>Résumé ${crayon("essentiel", "le résumé", f)}</h3>${paragraphes(f.resume)}</section>`;
    if (f.ia && f.ia.resume) return `<section class="encart ia essentiel"><h3>Synthèse proposée par Albert, à vérifier ${crayon("essentiel", "cette synthèse", f)}</h3>${paragraphes(f.ia.resume)}
      ${RESERVES[f.ia.base] ? `<p class="reserve">${RESERVES[f.ia.base]}</p>` : ""}</section>`;
    if (f.extrait) return `<section class="encart extrait essentiel"><h3>Extrait ${crayon("essentiel", "l'extrait", f)}</h3>${paragraphes(M.nettoyerTexte(f.extrait))}</section>`;
    return '<section class="encart extrait essentiel" id="debut-texte" hidden><h3>Début du texte</h3><div></div></section>';
  }
  // Sous la synthèse d'Albert, l'extrait reçu reste consultable
  const extraitHtml = (f) => (!f.resume && f.ia && f.ia.resume && f.extrait
    ? `<details class="repli"><summary>Extrait fourni par la source</summary><div class="texte">${crayon("extrait", "l'extrait", f)}${paragraphes(M.nettoyerTexte(f.extrait))}</div></details>` : "");

  /* ---------- Correction d'une rubrique, au crayon ---------- */
  const CRAYON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="M11.7 1.3a1 1 0 0 1 1.4 0l1.6 1.6a1 1 0 0 1 0 1.4L5.6 13.4 1.5 14.5l1.1-4.1zM10.6 3.8 4 10.4l-.5 2.1 2.1-.5 6.6-6.6z"/></svg>';
  const surTexte = (rubrique) => ["cites", "texte"].includes(rubrique);
  function crayon(rubrique, objet, f) {
    const d = M.droits(etatLiseuse.modele.utilisateur, f);
    return (surTexte(rubrique) ? d.fournirTexte : d.qualifier) ? `<button type="button" class="crayon" data-geste="corriger" data-corrige="${rubrique}" title="Corriger ${objet}" aria-label="Corriger ${objet}">${CRAYON}</button>` : "";
  }
  const zoneSaisie = (texte, libelle, max = 18) => `<textarea data-saisie="texte" aria-label="${libelle}" rows="${Math.min(max, Math.max(4, Math.ceil(texte.length / 75) + texte.split("\n").length))}">${esc(texte)}</textarea>`;
  const valeur = (zone, nom) => zone.querySelector(`[data-saisie="${nom}"]`).value.trim();
  const texteCharge = (f) => (etatLiseuse.texte && etatLiseuse.texte.id === f.id ? M.articlesCites(etatLiseuse.texte.brut) : { texte: "", cites: [] });
  // La synthèse d'Albert n'est jamais modifiée : corrigée, elle devient le résumé de l'équipe
  const champEssentiel = (f) => (f.resume || (f.ia && f.ia.resume) ? "resume" : "extrait");
  // Chaque rubrique : ce qu'on lit (vue), ce qu'on corrige (saisie), et ce qu'on enregistre (lire : champs de la fiche, ou texte complet)
  const RUBRIQUES = {
    titre: {
      vue: (f) => `<h2>${esc(f.titre)} ${crayon("titre", "le titre, la source, la date ou le type", f)}</h2>
        <p class="meta">${esc([f.source ? f.source.nom : "Hors source suivie", f.typeMedia, dateFiche(f), f.voie ? "entrée : " + f.voie : ""].filter(Boolean).join(" · "))}</p>`,
      saisie: (f) => `<label class="champ"><span>Titre</span><input data-saisie="titre" value="${esc(f.titre)}"></label>
        <div class="grille"><label class="champ"><span>Date de publication</span><input type="date" data-saisie="date" value="${f.datePublication ? new Date(f.datePublication * 1000).toISOString().slice(0, 10) : ""}"></label>
        <label class="champ"><span>Type de document</span><select data-saisie="type">${options(M.VALEURS.typesMedia.map((t) => [t, t]), f.typeMedia, "—")}</select></label></div>
        <label class="champ"><span>Source</span><select data-saisie="source">${options([...etatLiseuse.modele.sources.values()].filter((s) => s.nom).sort(parNom).map((s) => [s.id, s.nom]), f.source ? f.source.id : "", "Hors source suivie")}</select></label>`,
      lire: (z) => { const date = valeur(z, "date"); return valeur(z, "titre") ? { champs: { titre: valeur(z, "titre"), datePublication: date ? Date.parse(date + "T00:00:00Z") / 1000 : null, typeMedia: valeur(z, "type"), source: Number(valeur(z, "source")) || 0 } } : { erreur: "Le titre ne peut pas être vide." }; },
    },
    essentiel: {
      vue: (f) => essentielHtml(f),
      saisie: (f) => (champEssentiel(f) === "extrait" ? zoneSaisie(M.nettoyerTexte(f.extrait), "Extrait") : zoneSaisie(f.resume || f.ia.resume, "Résumé")
        + (f.resume ? "" : '<p class="meta">Votre version deviendra le résumé de la fiche. La proposition d\'Albert reste conservée à part.</p>')),
      lire: (z, f) => ({ champs: { [champEssentiel(f)]: valeur(z, "texte") } }),
    },
    extrait: { vue: extraitHtml, saisie: (f) => zoneSaisie(M.nettoyerTexte(f.extrait), "Extrait"), lire: (z) => ({ champs: { extrait: valeur(z, "texte") } }) },
    commentaire: {
      vue: (f) => (f.commentaire ? `<section class="encart commentaire"><h3>${ANALYSE} ${f.statut === S.aQualifier ? "" : crayon("commentaire", "l'analyse", f)}</h3>${paragraphes(f.commentaire)}</section>` : ""),
      saisie: (f) => zoneSaisie(f.commentaire, ANALYSE), lire: (z) => ({ champs: { commentaire: valeur(z, "texte") } }),
    },
    cites: {
      vue: (f) => { const { cites } = texteCharge(f); return cites.length ? `<section class="encart cites" id="articles-cites"><h3>Articles cités (${cites.length}) ${crayon("cites", "les articles cités", f)}</h3><ul>${cites.map((c) => `<li><a href="${esc(c.lien)}" target="_blank" rel="noopener noreferrer">${esc(c.nom)} ↗</a></li>`).join("")}</ul></section>` : ""; },
      saisie: (f) => '<p class="meta">Un article par ligne : nom du média, deux-points, adresse.</p>' + zoneSaisie(texteCharge(f).cites.map((c) => `${c.nom} : ${c.lien}`).join("\n"), "Articles cités"),
      lire: (z, f) => { const { erreur, cites } = M.lireCites(valeur(z, "texte")); return erreur ? { erreur: `Adresse manquante ou illisible : « ${erreur.slice(0, 80)} »` } : { brut: M.avecCites(texteCharge(f).texte, cites) }; },
    },
    texte: {
      vue: (f) => { const t = etatLiseuse.texte; return `<p class="meta">${esc((t && t.origine) || "")} ${crayon("texte", "le texte complet", f)}</p>` + paragraphes(M.nettoyerTexte(texteCharge(f).texte)); },
      saisie: (f) => zoneSaisie(M.nettoyerTexte(texteCharge(f).texte), "Texte complet", 24),
      lire: (z, f) => (valeur(z, "texte") ? { brut: M.avecCites(valeur(z, "texte"), texteCharge(f).cites) } : { erreur: "Le texte ne peut pas être vide." }),
    },
  };
  const zoneRubrique = (nom) => document.querySelector(`#detail [data-rubrique="${nom}"]`);
  const montrerRubrique = (nom, f) => { if (zoneRubrique(nom) && !etatLiseuse.editions.has(nom)) zoneRubrique(nom).innerHTML = RUBRIQUES[nom].vue(f); };
  function corriger(nom, f) {
    etatLiseuse.editions.add(nom);
    const zone = zoneRubrique(nom);
    zone.innerHTML = `<div class="correction">${RUBRIQUES[nom].saisie(f)}<div class="actions"><button type="button" class="principal" data-geste="enregistrer-correction" data-corrige="${nom}">Enregistrer</button>
      <button type="button" class="secondaire" data-geste="annuler-correction" data-corrige="${nom}">Annuler</button></div></div>`;
    zone.querySelector("[data-saisie]").focus();
  }
  function annulerCorrection(nom, f) {
    etatLiseuse.editions.delete(nom);
    montrerRubrique(nom, f);
    const bouton = zoneRubrique(nom).querySelector(".crayon");
    if (bouton) bouton.focus();
  }
  async function enregistrerCorrection(nom, f, bouton) {
    const { erreur, champs, brut } = RUBRIQUES[nom].lire(zoneRubrique(nom), f);
    if (erreur) return message(erreur, true);
    let action;
    if (brut === undefined) action = M.actionCorrection(f.id, champs);
    else {
      const max = etatLiseuse.modele.config.extraction.plafond_caracteres;
      if (brut.length > max) return message(`Texte trop long : ${max.toLocaleString("fr-FR")} caractères au plus.`, true);
      try {
        const ligne = (await lireEnregistrements(M.TABLES.textes, { Fiche: [f.id] }))[0];
        if (!ligne) return message("Texte introuvable : rien n'a été enregistré.", true);
        action = M.actionCorrectionTexte(ligne.id, brut);
      } catch (e) { console.error(e); return message("Lecture de l'ancien texte impossible : rien n'a été enregistré.", true); }
    }
    bouton.disabled = true;
    if (!(await ecrire([action], "Correction enregistrée."))) { bouton.disabled = false; return; }
    if (etatLiseuse.ouverte !== f.id) return;
    // la qualification en cours de saisie n'est pas perdue : seuls les champs corrigés y sont reportés, si l'agent n'y a pas écrit autre chose
    for (const cle of ["resume", "commentaire"]) {
      const q = champs && cle in champs && $("q-" + cle);
      if (q && ["", f[cle], cle === "resume" && f.ia ? f.ia.resume : ""].includes(q.value.trim())) q.value = champs[cle];
    }
    if (champs && "resume" in champs && !f.resume && f.ia) etatLiseuse.reprise = f.id; // synthèse d'Albert corrigée : reprise, pas refusée
    if (champs) Object.assign(f, champs);
    else etatLiseuse.texte = { ...etatLiseuse.texte, brut, origine: ORIGINES.Agent };
    etatLiseuse.editions.delete(nom);
    Object.keys(RUBRIQUES).forEach((r) => { if (surTexte(r) === (brut !== undefined)) montrerRubrique(r, f); });
  }
  const ORIGINES = { Page: "Lu sur la page de l'article", Flux: "Fourni par le flux de la source", Lettre: "Tiré de la lettre d'information", Agent: "Fourni ou corrigé par un agent" };

  async function afficherTexte(f) {
    const ouverte = () => etatLiseuse.ouverte === f.id && $("texte-complet");
    const etat = (raison) => { if (ouverte()) $("etat-texte").textContent = raison; };
    const montrer = ({ brut }) => {
      if (!ouverte()) return;
      const { texte } = M.articlesCites(brut);
      montrerRubrique("cites", f);
      montrerRubrique("texte", f);
      $("texte-complet").hidden = false;
      $("etat-texte").textContent = "";
      const debut = $("debut-texte") && M.debutDuTexte(texte);
      if (debut) { $("debut-texte").lastElementChild.innerHTML = paragraphes(debut); $("debut-texte").hidden = false; }
    };
    if (!M.texteAffichable(etatLiseuse.modele.config, f)) return etat("Le texte complet de cette source n'est pas affiché (droits de la presse) : lisez l'article sur le site.");
    if (!f.texteDisponible) {
      const recente = f.collecteLe && Date.now() / 1000 - f.collecteLe < 900;
      return etat(recente && f.lien ? "Texte en cours de lecture : il apparaîtra dans quelques minutes." : "Texte indisponible : la page n'a pas pu être lue.");
    }
    const connu = etatLiseuse.texte && etatLiseuse.texte.id === f.id;
    if (connu) montrer(etatLiseuse.texte);
    else etat("Lecture du texte…");
    try {
      const enregistrements = await lireEnregistrements(M.TABLES.textes, { Fiche: [f.id] });
      const t = enregistrements[0] && enregistrements[0].fields;
      if (!t || !t.Texte) return etat("Texte indisponible.");
      const origine = ORIGINES[t.Origine] || "";
      if (connu && etatLiseuse.texte && (etatLiseuse.texte.brut === t.Texte || etatLiseuse.editions.size)) return;
      if (etatLiseuse.ouverte !== f.id) return;
      etatLiseuse.texte = { id: f.id, brut: t.Texte, origine: origine + (t.Article_payant ? " · article payant" : "") };
      montrer(etatLiseuse.texte);
    } catch (erreur) {
      console.error(erreur);
      etat("Lecture du texte impossible (" + erreur.message + ").");
    }
  }

  /* ---------- Qualification (contributeurs, référents et animateur) ---------- */
  const cases = (nom, valeurs, choisies) => `<div class="cases">${valeurs.map(([v, libelle]) =>
    `<label><input type="checkbox" name="${nom}" value="${esc(v)}"${choisies.map(String).includes(String(v)) ? " checked" : ""}>${esc(libelle)}</label>`).join("")}</div>`;
  function qualificationHtml(f) {
    const m = etatLiseuse.modele;
    const V = M.VALEURS;
    const axe = f.axe || f.axePressenti || "";
    const lienFiche = (id, texte) => (m.parFiche.get(id) ? `<button type="button" class="lien" data-ouvrir="${id}">${esc(texte)}</button>` : esc(texte) + " (non visible)");
    const tagsValides = m.tags.filter((g) => g.statut === "Validé").sort((a, b) => (b.axe === axe) - (a.axe === axe));
    const exigees = M.obligatoires(m.config);
    const marque = (id) => (exigees.includes(id) && id !== "commentaire" ? " (obligatoire)" : "");
    const champ = (id, libelle, html) => `<label class="champ" data-champ="${id}"><span>${libelle}${marque(id)}</span>${html}<span class="erreur" data-erreur="${id}"></span></label>`;
    const attente = M.attendConfirmation(m.utilisateur, f);
    const aConfirmer = f.confirmation && !attente;
    const demandeur = f.confirmationParNom ? esc(f.confirmationParNom) : "Un collègue";
    const destinataire = f.nomAxe ? `du référent de l'axe « ${esc(f.nomAxe)} »` : "de l'animateur (fiche sans axe)";
    const selection = (id, valeurs, valeur) => `<select id="q-${id}">${options(valeurs, valeur, "—")}</select>`;
    return `<section class="qualification${aConfirmer ? " a-confirmer" : ""}" id="qualification"><h3>${aConfirmer ? "Qualification à confirmer" : "Qualification"}</h3>
      ${f.doublonDe ? `<p class="alerte">Doublon de ${lienFiche(f.doublonDe, "cette fiche")} : à rejeter avec le motif « Doublon ».</p>` : ""}
      ${f.procheDe ? `<p class="alerte">Titre très proche de ${lienFiche(f.procheDe, "cette fiche")} : comparez avant de retenir.</p>` : ""}
      ${f.confirmation ? `<p class="alerte" id="confirmation-demandee">${attente
        ? `<strong>En attente de confirmation ${destinataire}</strong>${M.aDemandeConfirmation(m.utilisateur, f) ? ", que vous avez demandée" : f.confirmationParNom ? ", demandée par " + demandeur : ""}.`
        : `<strong>${demandeur} vous demande de confirmer cette qualification.</strong> Relisez, corrigez si besoin, puis confirmez ou rejetez.`}${f.questionConfirmation ? `<br>Question : « ${esc(f.questionConfirmation)} »` : ""}</p>` : ""}
      ${attente ? "" : propositionsHtml(f)}
      ${champ("axe", "Axe", selection("axe", m.axes.filter((a) => a.actif).map((a) => [a.id, a.nom]), axe))}
      ${champ("resume", "Résumé", `<textarea id="q-resume" rows="4" placeholder="Deux ou trois phrases, qui remplaceront l'extrait au centre de la fiche">${esc(f.resume || "")}</textarea>`)}
      <div class="grille">
        ${champ("nature", "Nature", selection("nature", m.config.natures.map((n) => [n, n]), f.nature))}
        ${champ("interet", "Intérêt", selection("interet", V.interets.map((n) => [n, n]), f.interet))}
        ${champ("droits", "Droits", selection("droits", V.droits.map((n) => [n, n]), f.droits))}
        ${champ("diffusion", "Diffusion", selection("diffusion", V.diffusions.map((n) => [n, n]), f.diffusion))}
      </div>
      <fieldset class="champ" data-champ="publics"><legend>Publics${marque("publics")}</legend>${cases("publics", m.config.publics.map((p) => [p, p]), f.publics)}<span class="erreur" data-erreur="publics"></span></fieldset>
      <fieldset class="champ" data-champ="usages"><legend>Usages${marque("usages")}</legend>${cases("usages", V.usages.map((u) => [u, u]), f.usages.length ? f.usages : f.usagesPressentis)}<span class="erreur" data-erreur="usages"></span></fieldset>
      <fieldset class="champ"><legend>Tags</legend>${cases("tags", tagsValides.map((g) => [g.id, g.libelle]), f.tags)}
        <div class="actions"><input id="q-nouveau-tag" placeholder="Proposer un tag" aria-label="Proposer un tag"><button type="button" class="secondaire" data-geste="proposer-tag">Proposer</button></div></fieldset>
      ${champ("commentaire", `${ANALYSE} ${AIDE_ANALYSE}`, `<textarea id="q-commentaire" rows="3">${esc(f.commentaire || "")}</textarea>`)}
      ${attente ? "" : `<div class="actions decision">
        <button type="button" class="retenir" data-geste="retenir">${f.statut === S.retenu ? "Enregistrer la qualification" : aConfirmer ? "Confirmer et retenir" : "Retenir"}</button>
        <span class="espace"></span>
        <select id="q-motif" aria-label="Motif du rejet">${options(V.motifsRejet.map((v) => [v, v]), f.doublonDe ? "Doublon" : "", "Motif du rejet…")}</select>
        <button type="button" class="rejeter" data-geste="rejeter">Rejeter</button>
      </div>`}
      ${m.confirmationInstallee && f.statut === S.aQualifier && !aConfirmer ? `<p class="meta" id="q-referent" hidden>Vous êtes le référent de cet axe : retenez ou rejetez directement, sans demander confirmation.</p>
        <div class="actions" id="q-demande"><input id="q-question" value="${esc(f.questionConfirmation)}" placeholder="Question au référent (facultative)" aria-label="Question au référent de l'axe (facultative)">
        <button type="button" class="secondaire" data-geste="confirmation">${f.confirmation ? "Mettre à jour la demande" : "Demander confirmation"}</button>
        ${f.confirmation ? '<button type="button" class="secondaire" data-geste="annuler-confirmation">Annuler la demande</button>' : ""}</div>
        ${attente ? '<p class="meta">Pour retenir ou rejeter sans attendre, annulez d\'abord la demande.</p>' : ""}` : ""}</section>`;
  }
  // Se demander confirmation à soi-même n'a pas de sens : l'axe choisi décide de ce qui s'affiche
  function montrerDemande() {
    if (!$("q-demande")) return;
    const f = etatLiseuse.modele.parFiche.get(etatLiseuse.ouverte);
    const referent = !!f && !f.confirmation && etatLiseuse.modele.utilisateur.axesReferent.includes(Number($("q-axe").value));
    $("q-demande").hidden = referent;
    $("q-referent").hidden = !referent;
  }
  function lireQualification() {
    const valeur = (id) => ($("q-" + id) ? $("q-" + id).value : "");
    const coches = (nom) => [...document.querySelectorAll(`#qualification input[name="${nom}"]:checked`)].map((c) => c.value);
    return { axe: valeur("axe"), nature: valeur("nature"), interet: valeur("interet"), droits: valeur("droits"), diffusion: valeur("diffusion"),
      publics: coches("publics"), usages: coches("usages"), tags: coches("tags"), resume: valeur("resume"), commentaire: valeur("commentaire") };
  }
  function montrerErreurs(conteneur, erreurs) {
    conteneur.querySelectorAll("[data-erreur]").forEach((e) => (e.textContent = erreurs[e.dataset.erreur] || ""));
    conteneur.querySelectorAll("[data-champ]").forEach((c) => c.classList.toggle("invalide", !!erreurs[c.dataset.champ]));
    const premier = conteneur.querySelector(".invalide input, .invalide select, .invalide textarea");
    if (premier) premier.focus();
    return Object.keys(erreurs).length === 0;
  }
  async function retenir(f) {
    const q = lireQualification();
    if (!montrerErreurs($("qualification"), M.controlerQualification(q, etatLiseuse.modele.config))) return message("Il manque des informations pour retenir la fiche.", true);
    const nouveau = f.statut !== S.retenu;
    const issue = M.issueProposition(f, q, etatLiseuse.reprise === f.id);
    const r = await ecrire([M.actionQualification(f.id, q, nouveau, issue)],
      nouveau ? (etatLiseuse.onglet === "qualifier" ? `Fiche ${f.confirmation ? "confirmée et " : ""}retenue : elle quitte la file « À qualifier ».` : "Fiche retenue.") : "Qualification enregistrée.");
    if (r) {
      etatLiseuse.saisie = false;
      suivreProposition(f, issue, q.resume);
    }
  }
  async function rejeter(f) {
    const motif = $("q-motif").value;
    if (!motif) { $("q-motif").focus(); return message("Choisissez le motif du rejet.", true); }
    const issue = M.issueProposition(f, null);
    const r = await ecrire([M.actionRejet(f.id, motif, issue)], `Fiche rejetée (${motif}) : elle n'apparaît plus dans le fil.`);
    if (r) {
      fermer();
      suivreProposition(f, issue, "");
    }
  }

  // La fiche reste « À qualifier » ; elle passe en tête de la file du référent de son axe
  async function demanderConfirmation(f) {
    const r = await ecrire([M.actionConfirmation(f.id, lireQualification(), $("q-question").value)],
      "Confirmation demandée : votre qualification est gardée, la fiche passe en tête de la file du référent.");
    if (r) etatLiseuse.saisie = false;
  }

  async function proposerTag(libelle) {
    const connu = M.trouverTag(etatLiseuse.modele.tags, libelle);
    if (connu) return message(`Le tag « ${connu.libelle} » existe déjà (${connu.statut.toLowerCase() || "sans statut"}).`, true);
    return ecrire([["AddRecord", M.TABLES.tags, null, { Libelle: libelle, Axe: Number($("q-axe").value) || 0, Statut: "Proposé" }]],
      `Tag « ${libelle} » proposé : l'animateur le validera.`);
  }

  /* ---------- Gestes sur la fiche ouverte ---------- */
  // La fiche se referme, sauf si une saisie y est en cours
  async function remettreNonLue(f) {
    if (!f.lecture) return;
    if (!(await ecrire([M.actionLecture(f, { luLe: null })], "Fiche remise en non lue."))) return;
    if (!etatLiseuse.saisie && !etatLiseuse.editions.size) fermer();
  }
  async function geste(nom, f, bouton) {
    switch (nom) {
      case "fermer": return fermer();
      case "aller-qualification": return $("qualification").scrollIntoView({ block: "start" });
      case "favori": return ecrire([M.actionLecture(f, { favori: !(f.lecture && f.lecture.favori) })], f.lecture && f.lecture.favori ? "Retirée des favoris." : "Ajoutée aux favoris.");
      case "proposer": return ecrire([M.actionLecture(f, { propose: !(f.lecture && f.lecture.propose) })], f.lecture && f.lecture.propose ? "Proposition retirée." : "Proposée à l'animateur pour la newsletter.");
      case "non-lue": return remettreNonLue(f);
      case "note": etatLiseuse.saisie = false; return ecrire([M.actionLecture(f, { note: $("note").value.trim() })], "Note enregistrée : vous seul la voyez.");
      case "relancer": bouton.disabled = true; return ecrire([M.actionRelance(f.id)], "Demande envoyée : le texte sera récupéré à nouveau dans quelques minutes.");
      case "corriger": return corriger(bouton.dataset.corrige, f);
      case "annuler-correction": return annulerCorrection(bouton.dataset.corrige, f);
      case "enregistrer-correction": return enregistrerCorrection(bouton.dataset.corrige, f, bouton);
      case "choisir-pdf": return $("t-pdf").click();
      case "fournir-texte": return fournirTexte(f);
      case "reprendre-ia": return reprendrePropositions(f);
      case "demander-ia": etatLiseuse.saisie = false; return ecrire([M.actionRedemanderIa(f)], (M.pageARelire(f) ? "Demande envoyée : la page est relue, puis Albert reprend la fiche. " : "Demande envoyée : ") + "Albert passe tous les quarts d'heure, de 7 h à 21 h.");
      case "retenir": return retenir(f);
      case "rejeter": return rejeter(f);
      case "confirmation": return demanderConfirmation(f);
      case "annuler-confirmation": return ecrire([M.actionAnnulerConfirmation(f.id)], "Demande de confirmation annulée.");
      case "proposer-tag": {
        const libelle = $("q-nouveau-tag").value.trim();
        if (!libelle) return $("q-nouveau-tag").focus();
        if (await proposerTag(libelle)) $("q-nouveau-tag").value = "";
        return;
      }
      case "proposer-tag-ia": {
        bouton.disabled = true;
        // une saisie en cours empêche de redessiner la fiche : le bouton est remplacé sur place
        if (await proposerTag(bouton.dataset.libelle)) bouton.outerHTML = '<span class="meta">proposé, en attente de l\'animateur</span>';
        else bouton.disabled = false;
      }
    }
  }

  /* ---------- Ajouter une lecture (signalement) ---------- */
  function ouvrirSignalement() {
    const m = etatLiseuse.modele;
    $("formulaire-signaler").innerHTML = `<h2 id="titre-signaler">Ajouter une lecture</h2>
      <label class="champ" data-champ="lien"><span>Lien de l'article</span><input id="s-lien" type="url" inputmode="url" placeholder="https://…" required><span class="erreur" data-erreur="lien"></span></label>
      <label class="champ"><span>Titre (facultatif : sans titre, celui de la page est repris à la lecture)</span><input id="s-titre" autocomplete="off"></label>
      <label class="champ" data-champ="source"><span>Source</span><select id="s-source"></select><span class="aide" id="s-aide-source"></span><span class="erreur" data-erreur="source"></span></label>
      <div class="nouvelle-source" id="s-nouvelle" hidden>
        <label class="champ"><span>Nom de la nouvelle source</span><input id="s-nom-source" autocomplete="off"></label>
        <label class="case-seule"><input type="checkbox" id="s-relever">Relever aussi ses prochains articles</label>
        <p class="aide">Sans cette case, la source est enregistrée mais n'alimente pas la veille.</p></div>
      <label class="champ"><span>Axe</span><select id="s-axe">${options(m.axes.filter((a) => a.actif).map((a) => [a.id, a.nom]), "", "Je ne sais pas")}</select></label>
      <fieldset class="champ"><legend>Usages</legend>${cases("s-usages", M.VALEURS.usages.map((u) => [u, u]), [])}</fieldset>
      <label class="champ"><span>${ANALYSE} ${AIDE_ANALYSE}, facultatif</span><textarea id="s-commentaire" rows="3"></textarea></label>
      <label class="champ"><span>Extrait ou texte collé (article payant, page imprimée)</span><textarea id="s-extrait" rows="4"></textarea></label>
      ${m.confirmationInstallee ? `<label class="case-seule"><input type="checkbox" id="s-confirmation">Demander confirmation au référent de l'axe</label>
      <label class="champ"><span>Question au référent (facultative)</span><textarea id="s-question" rows="2"></textarea></label>` : ""}
      <div id="s-resultat" aria-live="polite"></div>
      <div class="boutons"><button type="button" class="secondaire" data-geste="annuler">Annuler</button><button type="submit" class="principal" id="s-envoyer">Ajouter</button></div>`;
    proposerSource();
    $("dialogue-signaler").showModal();
    $("s-lien").focus();
  }
  // La source suit le lien : proposée seule si elle est la seule de ce site, sinon l'agent choisit
  function proposerSource() {
    const m = etatLiseuse.modele;
    const lien = $("s-lien").value;
    const site = M.siteDuLien(lien);
    const trouvees = M.sourcesDuLien(lien, m.sources).sort(parNom);
    const autres = [...m.sources.values()].filter((s) => s.nom && !trouvees.includes(s)).sort(parNom);
    const creer = site && M.droits(m.utilisateur).creerSource;
    const ligne = (s) => `<option value="${s.id}">${esc(s.nom)}</option>`;
    $("s-source").innerHTML = `<option value="">Hors source suivie</option>`
      + (creer ? `<option value="nouvelle">Nouvelle source : ${esc(site)}</option>` : "")
      + (trouvees.length ? `<optgroup label="Sources de ${esc(site)}">${trouvees.map(ligne).join("")}</optgroup>` : "")
      + (autres.length ? `<optgroup label="${trouvees.length ? "Autres sources" : "Sources"}">${autres.map(ligne).join("")}</optgroup>` : "");
    if (trouvees.length === 1) $("s-source").value = trouvees[0].id;
    $("s-aide-source").textContent = !site ? "Proposée d'après le lien." : trouvees.length === 1 ? "Reconnue d'après le lien."
      : trouvees.length ? `${trouvees.length} sources viennent de ce site : choisissez la bonne.` : "Ce site ne correspond à aucune source connue.";
    $("s-nom-source").value = site;
    montrerNouvelleSource();
  }
  const parNom = (a, b) => a.nom.localeCompare(b.nom, "fr");
  const montrerNouvelleSource = () => { $("s-nouvelle").hidden = $("s-source").value !== "nouvelle"; };
  async function envoyerSignalement(evenement) {
    evenement.preventDefault();
    const m = etatLiseuse.modele;
    const formulaire = $("formulaire-signaler");
    const saisie = { lien: $("s-lien").value, titre: $("s-titre").value, source: $("s-source").value, nomSource: $("s-nom-source").value, relever: $("s-relever").checked, commentaire: $("s-commentaire").value, axePressenti: $("s-axe").value, extrait: $("s-extrait").value,
      confirmation: !!$("s-confirmation") && $("s-confirmation").checked, question: $("s-question") ? $("s-question").value : "",
      usagesPressentis: [...formulaire.querySelectorAll('input[name="s-usages"]:checked')].map((c) => c.value) };
    if (!montrerErreurs(formulaire, M.controlerSignalement(saisie, m.config))) return;
    $("s-envoyer").disabled = true;
    const normalise = M.normaliserLien(saisie.lien, m.config.dedoublonnage.parametres_suivi);
    let connu = null;
    const locale = m.fiches.find((f) => f.lienNormalise === normalise);
    if (locale) connu = { fiche: locale.id, statut: locale.statut, date: locale.collecteLe };
    else {
      try {
        const vu = (await lireEnregistrements(M.TABLES.liens, { Lien: [normalise] }))[0];
        if (vu && vu.fields.Fiche) connu = { fiche: vu.fields.Fiche, statut: vu.fields.Statut_fiche, date: vu.fields.Fiche_creee_le };
      } catch (erreur) {
        console.warn("Vérification dans Liens_vus impossible, n8n repérera un éventuel doublon", erreur);
      }
    }
    if (connu) return montrerDejaConnu(connu);
    if (saisie.source === "nouvelle") {
      const s = await ecrire([M.actionNouvelleSource(saisie)]);
      if (!s) return ($("s-envoyer").disabled = false);
      saisie.source = s.retValues[0];
    }
    const r = await ecrire([M.actionSignalement(saisie)], M.demandeConfirmation(saisie)
      ? "Fiche ajoutée et confirmation demandée : elle passe en tête de la file du référent." : "Fiche ajoutée : vous pouvez la qualifier tout de suite.");
    if (r) {
      $("dialogue-signaler").close();
      if (r.retValues && r.retValues[0]) etatLiseuse.ouverte = r.retValues[0];
    } else $("s-envoyer").disabled = false;
  }
  function montrerDejaConnu(connu) {
    const m = etatLiseuse.modele;
    const statut = { [S.rejete]: "rejetée", [S.retenu]: "retenue", [S.aQualifier]: "à qualifier", [S.archive]: "archivée" }[connu.statut] || connu.statut || "inconnu";
    const quand = connu.date ? dates.date(connu.date, { day: "numeric", month: "long", year: "numeric" }) : "";
    $("s-resultat").innerHTML = `<p class="alerte"><strong>Déjà dans la veille</strong> : fiche ${esc(quand ? "du " + quand : "")}, statut ${esc(statut)}. Rien n'a été créé.</p>
      <div class="actions">
        ${m.parFiche.get(connu.fiche) && connu.statut !== S.rejete ? `<button type="button" class="secondaire" data-ouvrir="${connu.fiche}">Ouvrir la fiche</button>` : ""}
      </div>`;
    $("s-envoyer").hidden = true;
  }

  /* ---------- Mes sujets ---------- */
  function ouvrirSujets() {
    const m = etatLiseuse.modele;
    if (!m || !m.utilisateur) return;
    $("formulaire-sujets").innerHTML = `<h2 id="titre-sujets">Mes sujets</h2>
      <p class="meta">Les axes cochés servent au filtre « Mes sujets » de l'onglet « Tout le fonds ».</p>
      ${cases("axes-suivis", m.axes.filter((a) => a.actif).map((a) => [a.id, a.nom]), m.utilisateur.axesSuivis)}
      <div class="boutons"><button type="button" class="secondaire" data-geste="annuler">Annuler</button><button type="submit" class="principal">Enregistrer</button></div>`;
    $("dialogue-sujets").showModal();
  }
  async function enregistrerSujets(evenement) {
    evenement.preventDefault();
    const m = etatLiseuse.modele;
    const axes = [...$("formulaire-sujets").querySelectorAll('input[name="axes-suivis"]:checked')].map((c) => c.value);
    const r = await ecrire([M.actionSujets(m.utilisateur.agent, axes)], "Vos sujets sont enregistrés.");
    if (r) {
      $("dialogue-sujets").close();
      etatLiseuse.onglet = "fonds";
      etatLiseuse.filtres.sujets = "1";
      memoriser();
    }
  }

  /* ---------- Branchements ---------- */
  function brancher() {
    $("version").textContent = "v" + VERSION;
    $("bouton-signaler").addEventListener("click", ouvrirSignalement);
    $("bouton-sujets").addEventListener("click", ouvrirSujets);
    $("bouton-filtres").addEventListener("click", (e) => {
      $("filtres").hidden = !$("filtres").hidden;
      e.currentTarget.setAttribute("aria-expanded", String(!$("filtres").hidden));
    });
    let minuteurRecherche = null;
    $("recherche").addEventListener("input", (e) => {
      clearTimeout(minuteurRecherche);
      minuteurRecherche = setTimeout(() => { etatLiseuse.filtres.recherche = e.target.value; rendreFil(true); }, 250);
    });
    $("filtres").addEventListener("change", (e) => {
      const cle = e.target.dataset.filtre;
      if (!cle) return;
      etatLiseuse.filtres[cle] = e.target.value;
      memoriser();
      rendreFil(true);
    });
    $("onglets").addEventListener("click", (e) => {
      const b = e.target.closest("[data-onglet]");
      if (!b) return;
      etatLiseuse.onglet = b.dataset.onglet;
      etatLiseuse.filtres.nonLues = "";
      memoriser();
      rendreOnglets();
      rendreFiltres();
      rendreFil(true);
    });
    $("annuler-lu").addEventListener("click", (e) => { if (e.target.closest("button")) annulerToutLu(); });
    $("rapides").addEventListener("click", (e) => {
      if (e.target.closest("[data-tout-lu]")) return toutMarquerLu();
      const b = e.target.closest("[data-rapide]");
      if (!b) return;
      const cle = b.dataset.rapide;
      etatLiseuse.filtres[cle] = etatLiseuse.filtres[cle] ? "" : "1";
      if (cle === "nonLues") etatLiseuse.gardees.clear();
      memoriser();
      rendreFil(true);
      const bouton = $("rapides").querySelector(`[data-rapide="${cle}"]`);
      if (bouton) bouton.focus();
    });
    const ouvrirDepuis = (e) => {
      const c = e.target.closest("[data-fiche]");
      if (c) ouvrir(Number(c.dataset.fiche));
    };
    $("cartes").addEventListener("click", (e) => {
      const g = e.target.closest("[data-geste]");
      if (g && g.dataset.geste === "sujets") return ouvrirSujets();
      if (g && g.dataset.geste === "effacer-filtres") {
        Object.assign(etatLiseuse.filtres, { recherche: "", sujets: "", favoris: "", source: "", interet: "", axe: "", nature: "", tag: "", public: "", typeSource: "" });
        $("recherche").value = "";
        rendreFiltres();
        return rendreFil(true);
      }
      ouvrirDepuis(e);
    });
    $("blocs").addEventListener("toggle", nommerReplier, true);
    $("blocs").addEventListener("click", (e) => {
      if (e.target.closest("[data-replier]")) return toutReplier();
      const entete = e.target.closest("summary"); // choix de la personne, gardé quand le fil se redessine
      if (entete) { etatLiseuse.blocsOuverts[entete.parentNode.dataset.bloc] = !entete.parentNode.open; return; }
      const garder = e.target.closest("[data-garder]");
      if (garder) { garder.disabled = true; return ecrire([M.actionGarder(Number(garder.dataset.garder))], "Fiche gardée : elle passe dans « Intérêt moyen »."); }
      if (e.target.closest("[data-ecarter]")) return ecarter();
      const suite = e.target.closest("[data-suite]");
      if (suite) {
        const lot = etatLiseuse.modele.config.liseuse.lot_cartes || 30;
        etatLiseuse.lotsBlocs[suite.dataset.suite] = (etatLiseuse.lotsBlocs[suite.dataset.suite] || lot) + lot;
        return rendreBlocs(lot);
      }
      ouvrirDepuis(e);
    });
    $("blocs").addEventListener("keydown", (e) => { if (e.target.matches(".carte") && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); ouvrirDepuis(e); } });
    $("annuler-ecart").addEventListener("click", (e) => { if (e.target.closest("button")) annulerEcart(); });
    $("a-decider").addEventListener("click", (e) => {
      const b = e.target.closest("[data-retirer-theme]");
      if (!b) return ouvrirDepuis(e);
      const { theme, fiches } = M.aDecider(etatLiseuse.modele).themes[Number(b.dataset.retirerTheme)];
      b.disabled = true;
      ecrire([M.actionRetirerTheme(fiches)], `Thème « ${theme} » retiré. Il reviendra si Albert le retrouve dans une nouvelle fiche.`);
    });
    $("cartes").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); ouvrirDepuis(e); } });
    $("detail").addEventListener("click", (e) => {
      const o = e.target.closest("[data-ouvrir]");
      if (o) return ouvrir(Number(o.dataset.ouvrir));
      const g = e.target.closest("[data-geste]");
      const f = etatLiseuse.modele && etatLiseuse.modele.parFiche.get(etatLiseuse.ouverte);
      if (g && f) geste(g.dataset.geste, f, g);
    });
    $("detail").addEventListener("input", (e) => { if (e.target.closest(".correction")) return; etatLiseuse.saisie = true; if (e.target.id === "q-axe") montrerDemande(); });
    $("detail").addEventListener("change", (e) => { if (e.target.id === "t-pdf" && e.target.files[0]) { lirePdf(e.target.files[0]); e.target.value = ""; } });
    $("detail").addEventListener("toggle", (e) => { if (e.target.id === "texte-complet") etatLiseuse.texteDeplie = e.target.open ? etatLiseuse.ouverte : 0; }, true);
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("detail").hidden && !document.querySelector("dialog[open]")) {
      const correction = e.target.closest && e.target.closest(".correction");
      if (correction) annulerCorrection(correction.parentElement.dataset.rubrique, etatLiseuse.modele.parFiche.get(etatLiseuse.ouverte)); else fermer();
    } });
    $("formulaire-signaler").addEventListener("submit", envoyerSignalement);
    $("formulaire-signaler").addEventListener("input", (e) => { if (e.target.id === "s-lien") proposerSource(); if (e.target.id === "s-source") montrerNouvelleSource(); });
    // Entrée dans un champ n'envoie pas le signalement : seul le bouton « Ajouter » le fait
    $("formulaire-signaler").addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches("input, select")) e.preventDefault(); });
    $("formulaire-signaler").addEventListener("click", async (e) => {
      const o = e.target.closest("[data-ouvrir]");
      if (o) { $("dialogue-signaler").close(); return ouvrir(Number(o.dataset.ouvrir)); }
      const g = e.target.closest("[data-geste]");
      if (!g) return;
      if (g.dataset.geste === "annuler") return $("dialogue-signaler").close();
    });
    $("formulaire-sujets").addEventListener("submit", enregistrerSujets);
    $("formulaire-sujets").addEventListener("click", (e) => { if (e.target.closest('[data-geste="annuler"]')) $("dialogue-sujets").close(); });
    $("fil").addEventListener("scroll", remplirSiVisible, { passive: true });
  }

  brancher();
  grist.ready({ requiredAccess: "full" });
  grist.onRecords(() => planifierRechargement()); // Grist prévient à chaque changement de Fiches_veille
  planifierRechargement(0);
})();
