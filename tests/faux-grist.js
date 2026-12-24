// Faux Grist en mémoire pour tester la liseuse sans serveur : tables au format de fetchTable, actions Grist, API REST simulée.
(function () {
  const T = window.TABLES_TEST;
  const journal = (window.ACTIONS_ENVOYEES = []);
  let rappel = null;
  const prochainId = (t) => Math.max(0, ...T[t].id) + 1;
  function appliquer(a) {
    const [type, table, id, champs] = a;
    const t = T[table] || (T[table] = { id: [] });
    if (type === 'AddRecord') {
      const nouvel = prochainId(table);
      const valeurs = { ...champs };
      if (table === 'Lectures') Object.assign(valeurs, { Lu_le: valeurs.Lu_le || Math.floor(Date.now() / 1000), Agent_email: 'claire.martin@exemple.gouv.fr' });
      if (table === 'Fiches_veille') Object.assign(valeurs, { Collecte_le: Math.floor(Date.now() / 1000), Axe_file: valeurs.Axe_pressenti || 0, Signale_par_email: 'claire.martin@exemple.gouv.fr', Lien_normalise: valeurs.Lien });
      for (const k of Object.keys(t)) if (k !== 'id') t[k].push(valeurs[k] ?? null);
      for (const k of Object.keys(valeurs)) if (!t[k]) { t[k] = t.id.map(() => null); t[k].push(valeurs[k]); }
      t.id.push(nouvel);
      return nouvel;
    }
    if (type === 'RemoveRecord') {
      const i = t.id.indexOf(id);
      for (const k of Object.keys(t)) t[k].splice(i, 1);
      return null;
    }
    if (type === "BulkUpdateRecord") { id.forEach((n, k) => appliquer(["UpdateRecord", table, n, Object.fromEntries(Object.entries(champs).map(([c, v]) => [c, v[k]]))])); return null; }
    if (type === 'UpdateRecord') {
      const i = t.id.indexOf(id);
      for (const [k, v] of Object.entries(champs)) { if (!t[k]) t[k] = t.id.map(() => null); t[k][i] = v; }
      if (table === 'Fiches_veille' && champs.Axe) t.Axe_file[i] = champs.Axe;
      if (table === 'Agents' && champs.Axes_suivis) T.Utilisateurs.Axes_suivis[0] = champs.Axes_suivis;
      return null;
    }
  }
  window.grist = {
    ready() {},
    onRecords(fn) { rappel = fn; setTimeout(() => fn([]), 10); },
    docApi: {
      async fetchTable(nom) { if (!T[nom]) throw new Error('table absente ' + nom); return JSON.parse(JSON.stringify(T[nom])); },
      async applyUserActions(actions) { journal.push(...actions); const retValues = actions.map(appliquer); setTimeout(() => rappel && rappel([]), 20); return { retValues }; },
      async getAccessToken() { return { token: 'jeton-test', baseUrl: 'https://grist.test/api/docs/doc' }; },
    },
  };
  const fetchReel = window.fetch;
  window.fetch = async (url, ...reste) => {
    if (!String(url).startsWith('https://grist.test/')) return fetchReel(url, ...reste);
    const u = new URL(url);
    const table = u.pathname.split('/')[5];
    const filtre = JSON.parse(u.searchParams.get('filter') || '{}');
    const lignes = (window.REST_TEST[table] || []).filter((r) => Object.entries(filtre).every(([k, v]) => v.includes(r.fields[k])));
    return new Response(JSON.stringify({ records: lignes }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
})();
