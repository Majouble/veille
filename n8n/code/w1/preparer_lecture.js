// Prépare l'appel de W1a pour les fiches créées par ce passage.
const ctx = $('Une source à la fois').first().json;
const { lecture } = $('Fiches créées').first().json;
return [{ json: { reglages: ctx.reglages, config: ctx.config, fiches: lecture, lire: !!ctx.config.traitements.extraction && lecture.length > 0 } }];
