/* =====================================================================
   Veille — plan d'installation du document
   ---------------------------------------------------------------------
   Compare le document au schéma (schema.js) et propose des étapes : tables et colonnes manquantes, listes de choix,
   colonnes affichées par les références, clés de Config, pages de la liseuse et de l'administration. Rien n'est
   appliqué sans accord ; rien n'est renommé ni supprimé ; une colonne d'un autre type est signalée, pas convertie.

   Définit (window.VeillePlan) : lireMeta, planInstallation, ecarts.
   Utilise : Donnees, VeilleSchema.
   ===================================================================== */
(function (racine) {
  "use strict";
  const S = racine.VeilleSchema;
  const json = (v) => JSON.stringify(v);
  const estRef = (type) => /^Ref(List)?:/.test(type);

  // { Table: { ref, vue, colonnes: { Col: { ref, type, isFormula, formula, widgetOptions, recalcDeps } } } }
  async function lireMeta(Donnees) {
    const [tables, colonnes] = await Promise.all([Donnees.lire("_grist_Tables"), Donnees.lire("_grist_Tables_column")]);
    const parRef = {};
    const meta = {};
    tables.id.forEach((ref, i) => {
      const id = tables.tableId[i];
      if (!id || id.startsWith("GristHidden")) return;
      parRef[ref] = id;
      meta[id] = { ref, vue: (tables.primaryViewId || [])[i] || 0, colonnes: {} };
    });
    colonnes.id.forEach((ref, i) => {
      const table = parRef[colonnes.parentId[i]];
      const id = colonnes.colId[i];
      if (!table || !id || id === "manualSort" || id.startsWith("gristHelper")) return;
      meta[table].colonnes[id] = {
        ref, type: colonnes.type[i], isFormula: !!colonnes.isFormula[i], formula: colonnes.formula[i] || "",
        widgetOptions: colonnes.widgetOptions[i] || "", recalcDeps: (colonnes.recalcDeps || [])[i] || null,
        visibleCol: (colonnes.visibleCol || [])[i] || 0,
      };
    });
    return meta;
  }

  // Liste d'une colonne : celle de Config pour publics et natures (valeur par défaut si Config ne l'a pas encore)
  const choixVoulus = (c, config) => {
    if (!c.choixConfig) return c.choix || [];
    const v = config[`veille.${c.choixConfig}`];
    return Array.isArray(v) ? v : S.CONFIG_DEFAUTS[`veille.${c.choixConfig}`] || [];
  };
  const optionsChoix = (c, choixConfig) => {
    const choix = choixConfig && Array.isArray(choixConfig) ? choixConfig : c.choix || [];
    const o = { choices: choix };
    if (c.couleurs) o.choiceOptions = Object.fromEntries(Object.entries(c.couleurs).map(([v, coul]) => [v, { fillColor: coul }]));
    return o;
  };
  // Description d'une colonne pour AddVisibleColumn ; une formule d'initialisation se pose avec isFormula: false
  function description(c, config) {
    const d = { type: c.type, isFormula: !!c.formule, formula: c.formule || c.initiale || "" };
    if (c.choix) d.widgetOptions = json(optionsChoix(c, choixVoulus(c, config)));
    return d;
  }

  // Colonnes du schéma absentes du document, table par table
  function manquantes(meta) {
    const res = [];
    for (const t of S.TABLES) {
      const present = meta[t.id];
      for (const c of t.colonnes) if (!present || !present.colonnes[c.id]) res.push({ table: t.id, c, tableNeuve: !present });
    }
    return res;
  }

  // Colonnes présentes avec un autre type, ou une formule à la place d'une saisie (et inversement) : signalées
  function ecarts(meta) {
    const res = [];
    for (const t of S.TABLES) {
      if (!meta[t.id]) continue;
      for (const c of t.colonnes) {
        const p = meta[t.id].colonnes[c.id];
        if (!p) continue;
        if (p.type !== c.type) res.push(`${t.id}.${c.id} : type ${p.type} dans le document, ${c.type} attendu`);
        else if (!!c.formule !== p.isFormula) res.push(`${t.id}.${c.id} : ${p.isFormula ? "colonne formule" : "colonne de saisie"} dans le document, ${c.formule ? "formule" : "saisie"} attendue`);
      }
    }
    return res;
  }

  /* ---------- Étapes ---------- */
  // { id, titre, detail, coche, executer(Donnees, meta, config) } ; executer relit ce qu'il lui faut
  function planInstallation(meta, config) {
    const etapes = [];
    const manque = manquantes(meta);
    if (manque.length) {
      const tablesNeuves = [...new Set(manque.filter((m) => m.tableNeuve).map((m) => m.table))];
      etapes.push({
        id: "tables", coche: true, titre: "Créer les tables et les colonnes manquantes",
        detail: (tablesNeuves.length ? `${tablesNeuves.length} table(s) : ${tablesNeuves.join(", ")}. ` : "") +
          `${manque.length} colonne(s) en tout, formules et listes de choix comprises.`,
        executer: (Donnees) => creerTablesEtColonnes(Donnees, meta, config, manque),
      });
    }
    const declencheurs = S.TABLES.flatMap((t) => t.colonnes.filter((c) => c.declencheur).map((c) => ({ table: t.id, c })))
      .filter(({ table, c }) => {
        const p = meta[table] && meta[table].colonnes[c.id];
        const d = meta[table] && meta[table].colonnes[c.declencheur];
        return !p || !d || !Array.isArray(p.recalcDeps) || !p.recalcDeps.includes(d.ref);
      });
    if (declencheurs.length)
      etapes.push({
        id: "declencheurs", coche: true, titre: "Relancer les formules d'initialisation à chaque changement",
        detail: declencheurs.map(({ table, c }) => `${table}.${c.id} quand ${c.declencheur} change`).join(" ; "),
        executer: (Donnees) => poserDeclencheurs(Donnees, declencheurs),
      });
    const choixIncomplets = S.TABLES.flatMap((t) => t.colonnes.filter((c) => c.choix && meta[t.id] && meta[t.id].colonnes[c.id]).map((c) => ({ table: t.id, c })))
      .filter(({ table, c }) => {
        let o = {};
        try { o = JSON.parse(meta[table].colonnes[c.id].widgetOptions || "{}") || {}; } catch (_) { /* options illisibles */ }
        const voulus = choixVoulus(c, config);
        return voulus.some((v) => !(o.choices || []).includes(v));
      });
    if (choixIncomplets.length)
      etapes.push({
        id: "choix", coche: true, titre: "Compléter les listes de choix",
        detail: choixIncomplets.map(({ table, c }) => `${table}.${c.id}`).join(", ") + ". Les valeurs déjà présentes sont gardées.",
        executer: (Donnees) => completerChoix(Donnees, meta, config, choixIncomplets),
      });
    // colonnes affichées par les références : calculées sur le document tel qu'il est au moment de l'étape
    const aAfficher = (m) => S.TABLES.flatMap((t) => t.colonnes.filter((c) => estRef(c.type)).map((c) => ({ table: t.id, c, cible: c.type.split(":")[1] })))
      .filter(({ table, c, cible }) => S.AFFICHAGE[cible] && !(m[table] && m[table].colonnes[c.id] && m[table].colonnes[c.id].visibleCol));
    if (aAfficher(meta).length)
      etapes.push({
        id: "affichage", coche: true, titre: "Afficher des noms plutôt que des numéros dans les références",
        detail: `${aAfficher(meta).length} colonne(s) : un axe s'affiche par son nom, une fiche par son titre, un agent par son adresse.`,
        executer: (Donnees, m) => {
          const prets = aAfficher(m).filter(({ table, c, cible }) => m[table] && m[table].colonnes[c.id] && m[cible] && m[cible].colonnes[S.AFFICHAGE[cible]]);
          if (!prets.length) return null;
          return Donnees.ecrire(prets.map(({ table, c, cible }) => ["SetDisplayFormula", table, null, m[table].colonnes[c.id].ref, `$${c.id}.${S.AFFICHAGE[cible]}`])
            .concat(prets.map(({ table, c, cible }) => ["ModifyColumn", table, c.id, { visibleCol: m[cible].colonnes[S.AFFICHAGE[cible]].ref }])));
        },
      });
    const cles = Object.keys(S.CONFIG_DEFAUTS).filter((cle) => !(cle in config));
    if (cles.length)
      etapes.push({
        id: "config", coche: true, titre: "Ajouter les réglages manquants à Config",
        detail: `${cles.length} clé(s) avec leur valeur par défaut : ${cles.join(", ")}.`,
        executer: (Donnees) => Donnees.ecrire([["BulkAddRecord", "Config", cles.map(() => null),
          { Cle: cles, Valeur: cles.map((cle) => JSON.stringify(S.CONFIG_DEFAUTS[cle])) }]]),
      });
    return { etapes, ecarts: ecarts(meta) };
  }

  async function creerTablesEtColonnes(Donnees, meta, config, manque) {
    // 1. tables neuves, avec leurs seules colonnes de saisie qui ne désignent pas une autre table
    const neuves = [...new Set(manque.filter((m) => m.tableNeuve).map((m) => m.table))];
    const simples = (table) => manque.filter((m) => m.table === table && !m.c.formule && !m.c.initiale && !estRef(m.c.type));
    if (neuves.length)
      await Donnees.ecrire(neuves.map((table) => ["AddTable", table,
        simples(table).map(({ c }) => ({ id: c.id, type: c.type, isFormula: false, formula: "" }))]));
    // 2. le reste, une fois toutes les tables créées : références, formules d'initialisation, formules ; listes de choix
    const faites = new Set(neuves.flatMap((table) => simples(table).map(({ c }) => `${table}.${c.id}`)));
    const rang = (m) => (m.c.formule ? 2 : m.c.initiale ? 1 : 0);
    const reste = manque.filter((m) => !faites.has(`${m.table}.${m.c.id}`)).sort((a, b) => rang(a) - rang(b));
    const options = manque.filter((m) => faites.has(`${m.table}.${m.c.id}`) && m.c.choix)
      .map(({ table, c }) => ["ModifyColumn", table, c.id, { widgetOptions: description(c, config).widgetOptions }]);
    // AddVisibleColumn et non AddColumn : Grist n'affiche une colonne ajoutée par AddColumn que dans les données brutes
    const actions = reste.map(({ table, c }) => ["AddVisibleColumn", table, c.id, description(c, config)]).concat(options);
    if (actions.length) await Donnees.ecrire(actions);
  }

  async function poserDeclencheurs(Donnees, declencheurs) {
    // Grist refuse recalcDeps à la création d'une colonne et dans ModifyColumn : on le pose sur la métadonnée de la colonne
    const meta = await lireMeta(Donnees);
    const actions = [];
    for (const { table, c } of declencheurs) {
      const p = meta[table] && meta[table].colonnes[c.id];
      const d = meta[table] && meta[table].colonnes[c.declencheur];
      if (p && d) actions.push(["UpdateRecord", "_grist_Tables_column", p.ref, { formula: c.initiale, isFormula: false, recalcWhen: 0, recalcDeps: ["L", d.ref] }]);
    }
    if (actions.length) await Donnees.ecrire(actions);
  }

  async function completerChoix(Donnees, meta, config, liste) {
    await Donnees.ecrire(liste.map(({ table, c }) => {
      let o = {};
      try { o = JSON.parse(meta[table].colonnes[c.id].widgetOptions || "{}") || {}; } catch (_) { /* options illisibles : remplacées */ }
      const voulu = optionsChoix(c, choixVoulus(c, config));
      const choix = [...(o.choices || [])];
      for (const v of voulu.choices) if (!choix.includes(v)) choix.push(v);
      return ["ModifyColumn", table, c.id, { widgetOptions: json({ ...o, choices: choix, choiceOptions: { ...(voulu.choiceOptions || {}), ...(o.choiceOptions || {}) } }) }];
    }));
  }

  const api = { lireMeta, planInstallation, ecarts, optionsChoix };
  racine.VeillePlan = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
