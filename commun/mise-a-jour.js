/* Recharge un widget resté sur une ancienne version. GitHub Pages laisse le navigateur garder une page 10 minutes : à
   l'ouverture, on lit version.json sans cache et, si la version publiée diffère, on rouvre la page à une adresse neuve
   (?v=…), les autres paramètres de Grist étant conservés. Une seule fois par version : jamais de boucle.
   Définit : rien. Utilise : version.json à côté de la page, attribut data-version de la balise script. */
(async function () {
  "use strict";
  const actuelle = document.currentScript.dataset.version;
  try {
    const reponse = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!reponse.ok) return;
    const { version } = await reponse.json();
    const adresse = new URL(location.href);
    if (!version || version === actuelle || adresse.searchParams.get("v") === version) return;
    adresse.searchParams.set("v", version);
    location.replace(adresse);
  } catch (erreur) {
    console.warn("Contrôle de version impossible, le widget continue avec sa version", erreur);
  }
})();
