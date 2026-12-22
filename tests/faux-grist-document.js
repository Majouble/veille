// Faux Grist « document vide » pour tester l'administration : tables de métadonnées (_grist_*), actions de structure
// (AddTable, AddColumn, AddVisibleColumn, ModifyColumn, SetDisplayFormula, CreateViewSection) et de données, règles d'accès.
(function () {
  const D = (window.DOC_TEST = {
    _grist_Tables: { id: [], tableId: [], primaryViewId: [] },
    _grist_Tables_column: { id: [], parentId: [], colId: [], type: [], isFormula: [], formula: [], widgetOptions: [], recalcDeps: [], recalcWhen: [], visibleCol: [], label: [] },
    _grist_ACLResources: { id: [1], tableId: ['*'], colIds: ['*'] },
    _grist_ACLRules: { id: [], resource: [], aclFormula: [], permissionsText: [], rulePos: [], memo: [], userAttributes: [] },
    _grist_Views: { id: [], name: [] },
    _grist_Views_section_field: { id: [], parentId: [], colRef: [] },
    _grist_Views_section: { id: [], tableRef: [], options: [], title: [], parentKey: [] },
  });
  window.ACTIONS_ENVOYEES = [];
  const nouvelId = (t) => Math.max(0, ...D[t].id) + 1;
  function ajouter(t, champs) {
    const tab = D[t] || (D[t] = { id: [] });
    const id = nouvelId(t);
    for (const k of Object.keys(tab)) if (k !== 'id') tab[k].push(champs[k] ?? (k === 'manualSort' ? id : null));
    for (const k of Object.keys(champs)) if (!(k in tab)) { tab[k] = tab.id.map(() => null); tab[k].push(champs[k]); }
    tab.id.push(id);
    return id;
  }
  function modifier(t, id, champs) {
    const tab = D[t]; const i = tab.id.indexOf(id);
    if (i < 0) throw new Error(`ligne ${id} absente de ${t}`);
    for (const [k, v] of Object.entries(champs)) { if (!(k in tab)) tab[k] = tab.id.map(() => null); tab[k][i] = v; }
  }
  function supprimer(t, id) { const tab = D[t]; const i = tab.id.indexOf(id); for (const k of Object.keys(tab)) tab[k].splice(i, 1); }
  const refTable = (nom) => D._grist_Tables.id[D._grist_Tables.tableId.indexOf(nom)];
  // visible : la colonne s'affiche aussi dans les pages (vues « record »), comme AddVisibleColumn
  function ajouterColonne(table, colId, info, visible) {
    if (!D[table]) throw new Error(`table ${table} absente`);
    const m = /^Ref(List)?:(.+)$/.exec(info.type || '');
    if (m && !D[m[2]]) throw new Error(`Ref vers une table absente : ${m[2]}`);
    const parent = refTable(table);
    if (D._grist_Tables_column.colId.some((c, i) => c === colId && D._grist_Tables_column.parentId[i] === parent)) throw new Error(`colonne ${table}.${colId} déjà présente`);
    if ('recalcDeps' in info) throw new Error('AssertionError'); // comme Grist
    const ref = ajouter('_grist_Tables_column', { parentId: parent, colId, type: info.type || 'Any', isFormula: !!info.isFormula, formula: info.formula || '',
      widgetOptions: info.widgetOptions || '', recalcDeps: null, recalcWhen: 0, visibleCol: 0, label: colId });
    D[table][colId] = D[table].id.map(() => null);
    const s = D._grist_Views_section;
    if (visible) s.id.forEach((id, i) => { if (s.tableRef[i] === parent && s.parentKey[i] === 'record') ajouter('_grist_Views_section_field', { parentId: id, colRef: ref }); });
  }
  function appliquer(a) {
    const [type, t] = a;
    switch (type) {
      case 'AddTable': {
        if (D[t]) throw new Error(`table ${t} déjà présente`);
        const vue = ajouter('_grist_Views', { name: t });
        const ref = ajouter('_grist_Tables', { tableId: t, primaryViewId: vue });
        D[t] = { id: [], manualSort: [] };
        ajouter('_grist_Views_section', { tableRef: ref, options: '', title: '', parentKey: 'record' });
        for (const c of a[2]) ajouterColonne(t, c.id, c, true);
        return { id: t, table_id: t, views: [{ id: vue }] };
      }
      case 'AddColumn': ajouterColonne(t, a[2], a[3]); return a[2];
      case 'AddVisibleColumn': ajouterColonne(t, a[2], a[3], true); return a[2];
      case 'ModifyColumn': {
        if ('recalcDeps' in a[3]) throw new Error('AssertionError');
        const parent = refTable(t); const c = D._grist_Tables_column;
        const i = c.colId.findIndex((x, j) => x === a[2] && c.parentId[j] === parent);
        if (i < 0) throw new Error(`colonne ${t}.${a[2]} absente`);
        modifier('_grist_Tables_column', c.id[i], a[3]); return null;
      }
      case 'SetDisplayFormula': return null;
      case 'CreateViewSection': {
        const vue = ajouter('_grist_Views', { name: 'Nouvelle page' });
        const section = ajouter('_grist_Views_section', { tableRef: a[1], options: '{}', title: '', parentKey: a[3] });
        return { viewRef: vue, sectionRef: section };
      }
      case 'AddRecord': return ajouter(t, a[3]);
      case 'BulkAddRecord': return a[2].map((_, i) => ajouter(t, Object.fromEntries(Object.entries(a[3]).map(([k, v]) => [k, v[i]]))));
      case 'UpdateRecord': modifier(t, a[2], a[3]); return null;
      case 'BulkUpdateRecord': a[2].forEach((id, i) => modifier(t, id, Object.fromEntries(Object.entries(a[3]).map(([k, v]) => [k, v[i]])))); return null;
      case 'BulkRemoveRecord': a[2].forEach((id) => supprimer(t, id)); return null;
      default: throw new Error('action inconnue ' + type);
    }
  }
  window.grist = {
    ready() {}, onRecords() {},
    docApi: {
      async fetchTable(nom) {
        if (window.REGLES_ILLISIBLES && nom.startsWith('_grist_ACL')) throw new Error('Blocked by table read access rules');
        if (!D[nom]) throw new Error('Table not found "' + nom + '"');
        return JSON.parse(JSON.stringify(D[nom]));
      },
      async applyUserActions(actions) {
        const sauvegarde = JSON.stringify(D);
        window.ACTIONS_ENVOYEES.push(...actions);
        try { return { retValues: actions.map(appliquer) }; }
        catch (e) { const s = JSON.parse(sauvegarde); for (const k of Object.keys(D)) delete D[k]; Object.assign(D, s); throw e; } // tout ou rien
      },
    },
  };
})();
