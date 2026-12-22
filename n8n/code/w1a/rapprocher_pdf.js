// Rend à la page le texte de son PDF ; un PDF illisible laisse la page telle quelle.
const j = $input.item.json;
const d = $('Chercher le PDF joint').item.json;
return { json: { html: d.html, texte_joint: j.error ? '' : String(j.text || ''), lien_joint: d.pdf } };
