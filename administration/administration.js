/* =====================================================================
   Veille — administration : installer le document, poser les règles d'accès, préparer l'équipe, régler Config
   ---------------------------------------------------------------------
   Widget personnalisé en accès complet, réservé aux propriétaires (page liée à la table Administration).
   Quatre onglets : Installation (plan.js), Accès (acces.js), Équipe et contrôles, Réglages.

   Définit : rien de global (état dans etatAdmin).
   Utilise : Outils (esc, $), Donnees, VeilleSchema, VeillePlan, VeilleAcces, grist.
   ===================================================================== */
(function () {
  "use strict";

  const VERSION = "0.1.0-alpha.10 (22/12/2026)";
  const { esc, $ } = window.Outils;
  const S = window.VeilleSchema;
  const P = window.VeillePlan;
  const A = window.VeilleAcces;

  const etatAdmin = { onglet: "installation", meta: null, config: {}, configBrut: {}, configIds: {}, plan: null, acl: undefined };

  /* ---------- Outils d'affichage ---------- */
  function dire(id, texte, erreur) {
    const z = $(id);
    if (!z) return;
    z.textContent = texte;
    z.className = "statut" + (erreur ? " erreur" : texte ? " ok" : "");
  }
  function confirmer(texte, libelle) {
    return new Promise((ok) => {
      const d = $("confirmation");
      $("confirmation-texte").textContent = texte;
      $("confirmation-oui").textContent = libelle;
      const fin = (v) => { d.close(); ok(v); };
      $("confirmation-oui").onclick = () => fin(true);
      $("confirmation-non").onclick = () => fin(false);
      d.oncancel = () => ok(false);
      d.showModal();
    });
  }
  const erreurTexte = (e) => String((e && e.message) || e).slice(0, 400);

  /* ---------- Lecture du document ---------- */
  async function charger() {
    etatAdmin.meta = await P.lireMeta(Donnees);
    etatAdmin.config = {};
    etatAdmin.configIds = {};
    etatAdmin.configBrut = {};
    const config = etatAdmin.meta.Config ? await Donnees.lireSiPresente("Config") : null;
    if (config) config.id.forEach((id, i) => {
      const cle = String(config.Cle[i] || "");
      if (!cle) return;
      etatAdmin.configIds[cle] = id;
      etatAdmin.configBrut[cle] = String(config.Valeur[i] ?? "");
      try { etatAdmin.config[cle] = JSON.parse(config.Valeur[i]); } catch (_) { etatAdmin.config[cle] = undefined; }
    });
    etatAdmin.plan = P.planInstallation(etatAdmin.meta, etatAdmin.config);
    etatAdmin.acl = await A.lireAcl(Donnees);
  }
  async function recharger() {
    Donnees.viderCache();
    await charger();
    rendre();
  }

  /* ---------- Onglets ---------- */
  const ONGLETS = [["installation", "Installation"], ["acces", "Accès"], ["equipe", "Équipe et contrôles"], ["reglages", "Réglages"]];
  function rendre() {
    $("onglets").innerHTML = ONGLETS.map(([cle, libelle]) =>
      `<button type="button" role="tab" data-onglet="${cle}" aria-selected="${cle === etatAdmin.onglet}">${esc(libelle)}</button>`).join("");
    const rendus = { installation: rendreInstallation, acces: rendreAcces, equipe: rendreEquipe, reglages: rendreReglages };
    $("contenu").innerHTML = rendus[etatAdmin.onglet]();
  }

  /* ---------- Installation ---------- */
  function pagesExistantes() {
    return etatAdmin.pages || { liseuse: false, administration: false };
  }
  function rendreInstallation() {
    const { etapes, ecarts } = etatAdmin.plan;
    const pages = pagesExistantes();
    return `<section><h2>Plan d'installation</h2>
      <p class="aide">Modèle de données v${esc(S.VERSION_MODELE)}. Rien n'est appliqué sans votre accord ; rien n'est renommé ni supprimé.</p>
      ${etapes.length ? `<ul class="etapes">${etapes.map((e) => `<li><label><input type="checkbox" data-etape="${e.id}"${e.coche ? " checked" : ""}>
        <strong>${esc(e.titre)}</strong></label><p class="aide">${esc(e.detail)}</p><span class="statut" id="etape-${e.id}"></span></li>`).join("")}</ul>
        <button type="button" class="principal" data-geste="installer">Appliquer les étapes cochées</button>`
        : '<p class="bandeau ok">Le document est complet : toutes les tables, colonnes et réglages du modèle sont en place.</p>'}
      ${ecarts.length ? `<div class="bandeau alerte"><strong>Écarts signalés, non corrigés</strong> (à reprendre à la main dans Grist) :<ul>${ecarts.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></div>` : ""}
      <span class="statut" id="statut-installation"></span></section>
      <section><h2>Pages</h2>
      <ul class="etapes">
        <li><strong>Liseuse</strong> ${pages.liseuse ? '<span class="pastille ok">en place</span>' : `<button type="button" data-geste="page-liseuse"${etatAdmin.meta.Fiches_veille ? "" : " disabled"}>Créer la page</button>`}
          <p class="aide">Widget de la liseuse, en accès complet, données sélectionnées Fiches_veille. Adresse : ${esc(S.ADRESSES.liseuse(location.href))}</p></li>
        <li><strong>Administration protégée</strong> ${pages.administration ? '<span class="pastille ok">en place</span>' : `<button type="button" data-geste="page-admin"${etatAdmin.meta.Administration ? "" : " disabled"}>Créer la page</button>`}
          <p class="aide">Cette administration, liée à la table Administration que les règles réservent aux propriétaires. Une fois créée, ouvrez-la et supprimez la page actuelle si elle n'est pas protégée.</p></li>
      </ul><span class="statut" id="statut-pages"></span></section>`;
  }
  async function installer() {
    const cochees = etatAdmin.plan.etapes.filter((e) => document.querySelector(`[data-etape="${e.id}"]`).checked);
    if (!cochees.length) return dire("statut-installation", "Cochez au moins une étape.", true);
    if (!(await confirmer(`Appliquer ${cochees.length} étape(s) au document ?`, "Oui, appliquer"))) return;
    let echecs = 0;
    for (const e of cochees) {
      dire(`etape-${e.id}`, "En cours…");
      try {
        await e.executer(Donnees, etatAdmin.meta, etatAdmin.config);
        Donnees.viderCache();
        etatAdmin.meta = await P.lireMeta(Donnees); // l'étape suivante voit ce qui vient d'être créé
        dire(`etape-${e.id}`, "Fait.");
      } catch (err) {
        echecs++;
        console.error(err);
        dire(`etape-${e.id}`, "Refusé par Grist : " + erreurTexte(err), true);
      }
    }
    if (echecs) return dire("statut-installation", `${echecs} étape(s) refusée(s) : voir le détail ci-dessus. Les autres sont faites.`, true);
    await recharger();
    dire("statut-installation", "Installation faite. Posez maintenant les règles d'accès (onglet Accès).");
  }
  async function lirePages() {
    const sections = await Donnees.lireSiPresente("_grist_Views_section");
    const res = { liseuse: false, administration: false };
    if (!sections) return res;
    const liseuse = S.ADRESSES.liseuse(location.href);
    const admin = S.ADRESSES.administration(location.href);
    const tableAdmin = etatAdmin.meta.Administration && etatAdmin.meta.Administration.ref;
    sections.id.forEach((_, i) => {
      let o = {};
      try { o = JSON.parse(sections.options[i] || "{}"); o = JSON.parse(o.customView || "{}"); } catch (_) { return; }
      if (!o.url) return;
      if (o.url.startsWith(liseuse)) res.liseuse = true;
      if (o.url.startsWith(admin) && sections.tableRef[i] === tableAdmin) res.administration = true;
    });
    return res;
  }
  async function creerPage(table, titre, adresse) {
    const r = await Donnees.ecrire([["CreateViewSection", etatAdmin.meta[table].ref, 0, "custom", null, null]]);
    const cree = (r && r.retValues && r.retValues[0]) || {};
    if (!cree.sectionRef) throw new Error("Grist n'a pas indiqué la page créée");
    const sections = await Donnees.lire("_grist_Views_section");
    let options = {};
    try { options = JSON.parse(sections.options[sections.id.indexOf(cree.sectionRef)] || "{}") || {}; } catch (_) { options = {}; }
    options.customView = JSON.stringify({ mode: "url", url: adresse, access: "full", widgetOptions: {} });
    await Donnees.ecrire([
      ["UpdateRecord", "_grist_Views_section", cree.sectionRef, { options: JSON.stringify(options), title: titre }],
      ["UpdateRecord", "_grist_Views", cree.viewRef, { name: titre }],
    ]);
  }

  /* ---------- Accès ---------- */
  function rendreAcces() {
    const acl = etatAdmin.acl;
    if (acl === null) return '<p class="bandeau alerte">Les règles d\'accès ne sont lisibles et modifiables que par un propriétaire du document.</p>';
    const etat = A.etat(acl);
    const manquent = A.colonnesManquantes(etatAdmin.meta);
    const libelle = { absentes: ["alerte", "Aucune règle de la veille n'est en place : le document est ouvert à toute personne qui y a accès."],
      differentes: ["alerte", "Les règles en place diffèrent de celles du modèle (modifiées à la main, ou modèle mis à jour) : réappliquez-les."],
      "a-jour": ["ok", "Les règles de la veille sont en place et à jour."] }[etat];
    const sauvegarde = etatAdmin.configIds.acces && etatAdmin.config.acces;
    const regles = A.proposees();
    return `<section><h2>Règles d'accès</h2>
      <p class="bandeau ${libelle[0]}">${esc(libelle[1])}</p>
      ${manquent.length ? `<p class="bandeau alerte">Grist refusera ces règles tant que ces colonnes manquent : ${esc(manquent.join(", "))}. Terminez d'abord l'installation.</p>` : ""}
      <p class="aide">Appliquer remplace les règles des tables de la veille, la règle par défaut et l'attribut « Agent » ; les règles en place sont d'abord sauvegardées dans Config (clé « acces »). Vérifiez ensuite avec « Voir en tant que… » un contributeur, un référent, un lecteur et l'animateur.</p>
      <div class="actions"><button type="button" class="principal" data-geste="appliquer-acces"${manquent.length ? " disabled" : ""}>Appliquer les règles</button>
        ${sauvegarde ? `<button type="button" data-geste="restaurer-acces">Restaurer la sauvegarde du ${esc(new Date(sauvegarde.le).toLocaleString("fr-FR", { timeZone: "Europe/Paris" }))}</button>` : ""}</div>
      <span class="statut" id="statut-acces"></span>
      <details><summary>Voir les ${regles.reduce((n, e) => n + e.regles.length, 0)} règles proposées</summary>
      <table><thead><tr><th>Table</th><th>Condition, dans l'ordre</th><th>Droits</th><th>Mémo</th></tr></thead><tbody>
      ${regles.map((e) => e.regles.map((r) => `<tr><td>${esc(e.tableId === "*" ? "Par défaut" : e.tableId)}${e.colIds !== "*" ? `<br><span class="aide">${esc(e.colIds)}</span>` : ""}</td>
        <td><code>${esc(r.aclFormula)}</code></td><td><code>${esc(r.permissionsText)}</code></td><td>${esc(r.memo.replace(`${S.MEMO} — `, ""))}</td></tr>`).join("")).join("")}
      </tbody></table></details></section>`;
  }
  async function appliquerAcces() {
    if (!(await confirmer("Appliquer les règles d'accès de la veille ? Les personnes absentes de la table Agents, ou inactives, ne verront plus rien.", "Oui, appliquer"))) return;
    dire("statut-acces", "Application…");
    try {
      await A.appliquer(Donnees);
      await recharger();
      dire("statut-acces", "Règles appliquées. Vérifiez-les avec « Voir en tant que… » dans la page Règles d'accès de Grist.");
    } catch (err) {
      console.error(err);
      await recharger();
      dire("statut-acces", "Règles refusées par Grist : " + erreurTexte(err), true);
    }
  }
  async function restaurerAcces() {
    if (!(await confirmer("Remettre les règles sauvegardées dans Config ? Les règles actuelles de la veille seront remplacées.", "Oui, restaurer"))) return;
    try {
      const le = await A.restaurer(Donnees);
      await recharger();
      dire("statut-acces", `Règles du ${new Date(le).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })} restaurées.`);
    } catch (err) {
      console.error(err);
      dire("statut-acces", "Restauration refusée : " + erreurTexte(err), true);
    }
  }

  /* ---------- Équipe et contrôles ---------- */
  function lignes(table) {
    if (!table || !table.id) return [];
    return table.id.map((id, i) => Object.fromEntries(Object.keys(table).map((k) => [k, table[k][i]])));
  }
  const liste = (v) => (Array.isArray(v) && v[0] === "L" ? v.slice(1) : []);
  async function lireEquipe() {
    const [agents, utilisateurs, axes, tags, sources] = await Promise.all(["Agents", "Utilisateurs", "Axes", "Tags", "Sources"].map((t) => Donnees.lireSiPresente(t)));
    return { agents: lignes(agents), utilisateurs: lignes(utilisateurs), axes: lignes(axes), tags: lignes(tags), sources: lignes(sources) };
  }
  function controles(d) {
    const actifs = new Map(d.agents.filter((a) => a.Actif).map((a) => [a.id, a]));
    const axesActifs = new Set(d.axes.filter((a) => a.Actif).map((a) => a.id));
    const emailsUtil = new Set(d.utilisateurs.map((u) => String(u.Email || "").toLowerCase()));
    const sites = new Map();
    for (const s of d.sources) if (s.Site) sites.set(s.Site, (sites.get(s.Site) || 0) + 1);
    const noms = (l, f) => l.map(f).join(", ");
    const c = [];
    const ajout = (ok, texte, detail) => c.push({ ok, texte, detail });
    const sansAxe = d.sources.filter((s) => !liste(s.Axes).length);
    ajout(!sansAxe.length, "Chaque source a au moins un axe", noms(sansAxe, (s) => s.Nom));
    const doubles = [...sites].filter(([, n]) => n > 1).map(([s]) => s);
    ajout(!doubles.length, "Aucun site n'apparaît deux fois dans Sources", doubles.join(", "));
    const axesIncomplets = d.axes.filter((a) => a.Actif && (!actifs.has(a.Referent) || !actifs.has(a.Suppleant)));
    ajout(!axesIncomplets.length, "Chaque axe actif a un référent et un suppléant actifs", noms(axesIncomplets, (a) => a.Nom));
    const tagsOrphelins = d.tags.filter((t) => t.Statut !== "Abandonné" && !axesActifs.has(t.Axe));
    ajout(!tagsOrphelins.length, "Chaque tag est rattaché à un axe actif", noms(tagsOrphelins, (t) => t.Libelle));
    const automates = d.agents.filter((a) => a.Actif && a.Role_veille === "Automate");
    ajout(automates.length === 1, "Un seul compte de service actif (rôle Automate)", `${automates.length} trouvé(s)`);
    const animateurs = d.agents.filter((a) => a.Actif && a.Role_veille === "Animateur");
    ajout(animateurs.length >= 1, "Au moins un animateur actif", animateurs.length ? "" : "aucun");
    const sansLigne = d.agents.filter((a) => a.Email && !emailsUtil.has(String(a.Email).toLowerCase()));
    ajout(!sansLigne.length, "Chaque agent a sa ligne dans Utilisateurs (la liseuse le reconnaît ainsi)", noms(sansLigne, (a) => a.Email));
    return { liste: c, sansLigne };
  }
  function rendreEquipe() {
    const d = etatAdmin.equipe;
    if (!d) return '<p class="aide">Lecture de l\'équipe…</p>';
    if (!etatAdmin.meta.Agents || !etatAdmin.meta.Utilisateurs) return '<p class="bandeau alerte">Installez d\'abord le document (onglet Installation).</p>';
    const { liste: c, sansLigne } = controles(d);
    return `<section><h2>Équipe</h2>
      <p class="aide">${d.agents.length} agent(s) dans Agents, dont ${d.agents.filter((a) => a.Actif).length} actif(s) ; ${d.utilisateurs.length} ligne(s) dans Utilisateurs.</p>
      ${sansLigne.length ? `<button type="button" class="principal" data-geste="creer-utilisateurs">Créer les ${sansLigne.length} ligne(s) manquantes dans Utilisateurs</button>` : ""}
      <span class="statut" id="statut-equipe"></span></section>
      <section><h2>Contrôles des données de démarrage</h2>
      <ul class="controles">${c.map((x) => `<li class="${x.ok ? "ok" : "ko"}"><span aria-hidden="true">${x.ok ? "✔" : "✖"}</span> ${esc(x.texte)}${!x.ok && x.detail ? `<br><span class="aide">${esc(x.detail)}</span>` : ""}</li>`).join("")}</ul>
      <button type="button" data-geste="relire-equipe">Relire</button></section>`;
  }
  async function creerUtilisateurs() {
    const { sansLigne } = controles(etatAdmin.equipe);
    try {
      await Donnees.ecrire([["BulkAddRecord", "Utilisateurs", sansLigne.map(() => null), { Email: sansLigne.map((a) => a.Email) }]]);
      etatAdmin.equipe = await lireEquipe();
      rendre();
      dire("statut-equipe", `${sansLigne.length} ligne(s) créée(s).`);
    } catch (err) {
      dire("statut-equipe", "Refusé par Grist : " + erreurTexte(err), true);
    }
  }

  /* ---------- Réglages (Config) ---------- */
  const typeDe = (v) => (v === null ? "null" : Array.isArray(v) ? "liste" : typeof v);
  function rendreReglages() {
    if (!etatAdmin.meta.Config) return '<p class="bandeau alerte">Installez d\'abord le document (onglet Installation).</p>';
    return `<section><h2>Réglages de Config</h2>
      <p class="aide">Valeurs en JSON. Le format est vérifié avant l'enregistrement ; n8n relit Config à chaque passage, la liseuse à chaque ouverture. Les valeurs par défaut sont celles des spécifications.</p>
      ${Object.keys(S.CONFIG_DEFAUTS).map((cle) => {
        const present = cle in etatAdmin.config;
        const lisible = present && etatAdmin.config[cle] !== undefined;
        const texte = !present ? JSON.stringify(S.CONFIG_DEFAUTS[cle], null, 2) : lisible ? JSON.stringify(etatAdmin.config[cle], null, 2) : etatAdmin.configBrut[cle];
        const marque = !present ? ' <span class="pastille">absente : valeur par défaut</span>' : lisible ? "" : ' <span class="pastille ko">illisible : la valeur par défaut s\'applique</span>';
        return `<div class="reglage"><label for="r-${esc(cle)}"><code>${esc(cle)}</code>${marque}</label>
          <textarea id="r-${esc(cle)}" rows="${Math.min(8, texte.split("\n").length + 1)}" spellcheck="false">${esc(texte)}</textarea>
          <div class="actions"><button type="button" data-reglage="${esc(cle)}">Enregistrer</button><button type="button" class="lien" data-defaut="${esc(cle)}">Valeur par défaut</button>
          <span class="statut" id="s-${esc(cle)}"></span></div></div>`;
      }).join("")}</section>`;
  }
  async function enregistrerReglage(cle) {
    const zone = document.getElementById(`r-${cle}`);
    let v;
    try { v = JSON.parse(zone.value); } catch (e) { return dire(`s-${cle}`, "JSON illisible : " + e.message, true); }
    const attendu = typeDe(S.CONFIG_DEFAUTS[cle]);
    if (attendu !== "null" && v !== null && typeDe(v) !== attendu) return dire(`s-${cle}`, `Format attendu : ${attendu}`, true);
    const actions = [etatAdmin.configIds[cle]
      ? ["UpdateRecord", "Config", etatAdmin.configIds[cle], { Valeur: JSON.stringify(v) }]
      : ["AddRecord", "Config", null, { Cle: cle, Valeur: JSON.stringify(v) }]];
    // publics et natures : les listes de choix des colonnes suivent
    const nom = cle.replace("veille.", "");
    for (const t of S.TABLES) for (const c of t.colonnes) {
      const p = etatAdmin.meta[t.id] && etatAdmin.meta[t.id].colonnes[c.id];
      if (c.choixConfig !== nom || !p || !Array.isArray(v)) continue;
      let o = {};
      try { o = JSON.parse(p.widgetOptions || "{}") || {}; } catch (_) { o = {}; }
      actions.push(["ModifyColumn", t.id, c.id, { widgetOptions: JSON.stringify({ ...o, choices: [...new Set([...v, ...(o.choices || [])])] }) }]);
    }
    try {
      await Donnees.ecrire(actions);
      Donnees.viderCache();
      await charger();
      dire(`s-${cle}`, "Enregistré.");
    } catch (err) {
      dire(`s-${cle}`, "Refusé par Grist : " + erreurTexte(err), true);
    }
  }

  /* ---------- Branchements ---------- */
  async function surClic(e) {
    const onglet = e.target.closest("[data-onglet]");
    if (onglet) {
      etatAdmin.onglet = onglet.dataset.onglet;
      if (etatAdmin.onglet === "equipe" && etatAdmin.meta.Agents) etatAdmin.equipe = await lireEquipe();
      return rendre();
    }
    const r = e.target.closest("[data-reglage]");
    if (r) return enregistrerReglage(r.dataset.reglage);
    const d = e.target.closest("[data-defaut]");
    if (d) { document.getElementById(`r-${d.dataset.defaut}`).value = JSON.stringify(S.CONFIG_DEFAUTS[d.dataset.defaut], null, 2); return; }
    const g = e.target.closest("[data-geste]");
    if (!g) return;
    try {
      switch (g.dataset.geste) {
        case "installer": return await installer();
        case "appliquer-acces": return await appliquerAcces();
        case "restaurer-acces": return await restaurerAcces();
        case "creer-utilisateurs": return await creerUtilisateurs();
        case "relire-equipe": etatAdmin.equipe = await lireEquipe(); return rendre();
        case "page-liseuse":
          await creerPage("Fiches_veille", "Liseuse", S.ADRESSES.liseuse(location.href));
          etatAdmin.pages = await lirePages(); rendre();
          return dire("statut-pages", "Page « Liseuse » créée.");
        case "page-admin":
          await creerPage("Administration", "Administration", S.ADRESSES.administration(location.href));
          etatAdmin.pages = await lirePages(); rendre();
          return dire("statut-pages", "Page « Administration » créée : ouvrez-la, puis supprimez la page actuelle si elle n'est pas protégée.");
      }
    } catch (err) {
      console.error(err);
      dire("statut-pages", "Refusé par Grist : " + erreurTexte(err), true);
    }
  }

  async function demarrer() {
    $("version").textContent = "v" + VERSION;
    $("contenu").addEventListener("click", surClic);
    $("onglets").addEventListener("click", surClic);
    try {
      await charger();
      etatAdmin.pages = await lirePages();
      rendre();
    } catch (err) {
      console.error(err);
      $("contenu").innerHTML = `<p class="bandeau alerte">Lecture du document impossible : ${esc(erreurTexte(err))}. Le widget doit être en « accès complet au document ».</p>`;
    }
  }

  grist.ready({ requiredAccess: "full" });
  demarrer();
})();
