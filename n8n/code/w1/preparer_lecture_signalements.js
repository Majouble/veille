const base = $('Configuration').first().json;
const { lecture } = $('Trier les signalements').first().json;
return [{ json: { reglages: base.reglages, config: base.config, fiches: lecture, lire: lecture.length > 0 } }];
