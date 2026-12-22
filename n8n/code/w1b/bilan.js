// Bilan du passage, à lire dans n8n.
const lignes = $input.all().map((i) => i.json);
return [{ json: { fiches: lignes.length, proposees: lignes.filter((l) => !l.erreur).map((l) => ({ fiche: l.fiche, base: l.base })), erreurs: lignes.filter((l) => l.erreur) } }];
