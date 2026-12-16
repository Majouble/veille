/* =====================================================================
   Veille — règles d'accès : lecture, comparaison, sauvegarde, application, restauration
   ---------------------------------------------------------------------
   Reprend la méthode de l'administration de PRISME (onglet Accès) : écriture dans _grist_ACLResources et
   _grist_ACLRules, mémo « Veille — … » sur chaque règle, attribut utilisateur « Agent » (table Agents, par adresse).
   Appliquer remplace toutes les règles des tables du schéma, la règle par défaut et l'attribut ; les autres tables
   ne sont pas touchées. Les règles en place sont d'abord sauvegardées dans Config (clé « acces »).
   Seul un propriétaire peut lire et modifier les règles.

   Définit (window.VeilleAcces) : lireAcl, proposees, etat, colonnesManquantes, appliquer, restaurer.
   Utilise : Donnees, VeilleSchema.
   ===================================================================== */
(function (racine) {
  "use strict";
  const S = racine.VeilleSchema;
  const MEMO = S.MEMO;

  // null si les règles sont illisibles (pas propriétaire)
  async function lireAcl(Donnees) {
    let ressources, regles;
    try {
      [ressources, regles] = await Promise.all([Donnees.lire("_grist_ACLResources"), Donnees.lire("_grist_ACLRules")]);
    } catch (_) {
      return null;
    }
    const val = (t, c, i) => (t[c] ? t[c][i] : "");
    return {
      ressources: ressources.id.map((id, i) => ({ id, tableId: val(ressources, "tableId", i), colIds: val(ressources, "colIds", i) })),
      regles: regles.id.map((id, i) => ({
        id, resource: val(regles, "resource", i), aclFormula: String(val(regles, "aclFormula", i) || ""),
        permissionsText: String(val(regles, "permissionsText", i) || ""), rulePos: Number(val(regles, "rulePos", i) || 0),
        memo: String(val(regles, "memo", i) || ""), userAttributes: String(val(regles, "userAttributes", i) || ""),
      })).sort((a, b) => a.rulePos - b.rulePos),
    };
  }

  // [{ tableId, colIds, regles: [{ aclFormula, permissionsText, memo }] }]
  const proposees = () => S.REGLES.map((e) => ({
    tableId: e.table, colIds: e.colonnes,
    regles: e.regles.map(([aclFormula, permissionsText, memo]) => ({ aclFormula, permissionsText, memo: `${MEMO} — ${memo}` })),
  }));
  const tablesGerees = () => new Set(S.REGLES.map((e) => e.table));
  const estAttribut = (r) => { try { return JSON.parse(r.userAttributes).name === S.ATTRIBUT.name; } catch (_) { return false; } };

  // Règles en place qui seront remplacées : celles des tables du schéma, la règle par défaut, l'attribut « Agent »
  function aRemplacer(acl) {
    const parId = new Map(acl.ressources.map((r) => [r.id, r]));
    const gerees = tablesGerees();
    return acl.regles.filter((r) => {
      const res = parId.get(r.resource);
      if (!res) return false;
      if (r.userAttributes) return estAttribut(r);
      return r.memo.startsWith(MEMO) || gerees.has(res.tableId);
    });
  }

  // « absentes », « a-jour », « differentes » (ou null si illisibles)
  function etat(acl) {
    if (!acl) return null;
    const parId = new Map(acl.ressources.map((r) => [r.id, r]));
    const enPlace = acl.regles.filter((r) => !r.userAttributes && r.memo.startsWith(MEMO));
    if (!enPlace.length && !acl.regles.some(estAttribut)) return "absentes";
    const attribut = acl.regles.find(estAttribut);
    if (!attribut || attribut.userAttributes !== JSON.stringify(S.ATTRIBUT)) return "differentes";
    const actuelles = aRemplacer(acl).filter((r) => !r.userAttributes);
    const voulues = proposees();
    if (actuelles.length !== voulues.reduce((n, e) => n + e.regles.length, 0)) return "differentes";
    for (const e of voulues) {
      const res = acl.ressources.filter((r) => r.tableId === e.tableId && r.colIds === e.colIds).map((r) => r.id);
      const regles = acl.regles.filter((r) => !r.userAttributes && res.includes(r.resource));
      if (regles.length !== e.regles.length || regles.some((r, i) => r.aclFormula !== e.regles[i].aclFormula || r.permissionsText !== e.regles[i].permissionsText)) return "differentes";
    }
    return parId ? "a-jour" : "differentes";
  }

  // Grist refuse une règle qui cite une colonne absente : à vérifier avant d'appliquer
  function colonnesManquantes(meta) {
    const res = [];
    const tables = (t) => meta[t] && meta[t].colonnes;
    for (const e of S.REGLES) {
      if (e.table === "*") continue;
      if (!meta[e.table]) { res.push(`table ${e.table}`); continue; }
      const cols = e.colonnes === "*" ? [] : e.colonnes.split(",");
      for (const [formule] of e.regles) for (const m of formule.matchAll(/\b(?:rec|newRec)\.([A-Za-z_]+)/g)) cols.push(m[1]);
      for (const c of new Set(cols)) if (!tables(e.table)[c]) res.push(`${e.table}.${c}`);
    }
    if (!meta.Agents || !meta.Agents.colonnes.Email) res.push("Agents.Email (attribut utilisateur)");
    return [...new Set(res)];
  }

  // Sauvegarde des règles en place dans Config › acces
  async function sauvegarder(Donnees, acl) {
    const parId = new Map(acl.ressources.map((r) => [r.id, r]));
    const copie = {
      le: new Date().toISOString(),
      regles: acl.regles.map((r) => ({ ...parId.get(r.resource), ...r, id: undefined, resource: undefined }))
        .map(({ tableId, colIds, aclFormula, permissionsText, memo, userAttributes }) => ({ tableId, colIds, aclFormula, permissionsText, memo, userAttributes })),
    };
    const config = await Donnees.lire("Config");
    const i = config.Cle.indexOf("acces");
    await Donnees.ecrire([i >= 0
      ? ["UpdateRecord", "Config", config.id[i], { Valeur: JSON.stringify(copie) }]
      : ["AddRecord", "Config", null, { Cle: "acces", Valeur: JSON.stringify(copie) }]]);
  }

  // Écrit une liste d'ensembles { tableId, colIds, regles } et l'attribut, à la place de « remplacees »
  async function ecrireRegles(Donnees, ensembles, attributs, remplacees) {
    let acl = await lireAcl(Donnees);
    const trouver = (t, c) => acl.ressources.find((r) => r.tableId === t && r.colIds === c);
    const besoins = [{ tableId: "*", colIds: "*" }, ...ensembles];
    const manquantes = besoins.filter((e, i) => !trouver(e.tableId, e.colIds) && besoins.findIndex((x) => x.tableId === e.tableId && x.colIds === e.colIds) === i);
    if (manquantes.length) {
      await Donnees.ecrire(manquantes.map((e) => ["AddRecord", "_grist_ACLResources", null, { tableId: e.tableId, colIds: e.colIds }]));
      acl = await lireAcl(Donnees);
    }
    const ids = remplacees.map((r) => r.id);
    let position = Math.max(0, ...acl.regles.filter((r) => !ids.includes(r.id)).map((r) => r.rulePos).filter(Number.isFinite)) + 1;
    const defaut = trouver("*", "*");
    const ajouts = attributs.map((a) => ["AddRecord", "_grist_ACLRules", null,
      { resource: defaut.id, userAttributes: JSON.stringify(a), rulePos: position++, aclFormula: "", permissionsText: "", memo: "" }]);
    for (const e of ensembles) {
      const res = trouver(e.tableId, e.colIds);
      for (const r of e.regles) ajouts.push(["AddRecord", "_grist_ACLRules", null,
        { resource: res.id, aclFormula: r.aclFormula, permissionsText: r.permissionsText, memo: r.memo, rulePos: position++ }]);
    }
    await Donnees.ecrire([...(ids.length ? [["BulkRemoveRecord", "_grist_ACLRules", ids]] : []), ...ajouts]);
  }

  async function appliquer(Donnees) {
    const acl = await lireAcl(Donnees);
    if (!acl) throw new Error("règles illisibles : seul un propriétaire du document peut les modifier");
    await sauvegarder(Donnees, acl);
    await ecrireRegles(Donnees, proposees(), [S.ATTRIBUT], aRemplacer(acl));
  }

  // Remet les règles sauvegardées dans Config › acces (celles des tables du schéma et l'attribut)
  async function restaurer(Donnees) {
    const acl = await lireAcl(Donnees);
    if (!acl) throw new Error("règles illisibles : seul un propriétaire du document peut les modifier");
    const config = await Donnees.lire("Config");
    const i = config.Cle.indexOf("acces");
    if (i < 0) throw new Error("aucune sauvegarde dans Config");
    const copie = JSON.parse(config.Valeur[i]);
    const gerees = tablesGerees();
    const garder = copie.regles.filter((r) => r.userAttributes ? (() => { try { return JSON.parse(r.userAttributes).name === S.ATTRIBUT.name; } catch (_) { return false; } })()
      : r.memo.startsWith(MEMO) || gerees.has(r.tableId));
    const ensembles = [];
    for (const r of garder.filter((x) => !x.userAttributes)) {
      let e = ensembles.find((x) => x.tableId === r.tableId && x.colIds === r.colIds);
      if (!e) ensembles.push((e = { tableId: r.tableId, colIds: r.colIds, regles: [] }));
      e.regles.push(r);
    }
    const attributs = garder.filter((x) => x.userAttributes).map((x) => JSON.parse(x.userAttributes));
    await ecrireRegles(Donnees, ensembles, attributs, aRemplacer(acl));
    return copie.le;
  }

  const api = { lireAcl, proposees, etat, colonnesManquantes, appliquer, restaurer, aRemplacer };
  racine.VeilleAcces = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
