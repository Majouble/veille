/* =====================================================================
   Veille — lecture d'un PDF dans le navigateur
   ---------------------------------------------------------------------
   Extrait le texte d'un PDF choisi par l'agent, quand n8n n'a pas pu lire l'article. Le fichier reste sur le poste :
   seul son texte est ensuite rangé dans Grist. La bibliothèque (vendor/pdfjs, pdf.js 6.5.438 de Mozilla, licence
   Apache 2.0) n'est chargée qu'au premier PDF.

   Définit (window.LecturePdf) : lire(fichier, plafond) → { texte, pages, coupe }.
   Utilise : vendor/pdfjs.
   ===================================================================== */
(function () {
  "use strict";
  const DOSSIER = new URL("../vendor/pdfjs/", document.baseURI).href;
  let bibliotheque = null;
  function charger() {
    bibliotheque = bibliotheque || import(DOSSIER + "pdf.min.mjs").then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = DOSSIER + "pdf.worker.min.mjs";
      return pdfjs;
    });
    return bibliotheque;
  }
  async function lire(fichier, plafond) {
    const pdfjs = await charger();
    const chargement = pdfjs.getDocument({ data: new Uint8Array(await fichier.arrayBuffer()) });
    try {
      const pdf = await chargement.promise;
      let texte = "";
      let page = 0;
      while (page < pdf.numPages && texte.length < plafond) {
        const contenu = await (await pdf.getPage(++page)).getTextContent();
        texte += contenu.items.map((i) => (i.str || "") + (i.hasEOL ? "\n" : "")).join("") + "\n\n";
      }
      const coupe = texte.length > plafond || page < pdf.numPages;
      return { texte: texte.slice(0, plafond).replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim(), pages: pdf.numPages, coupe };
    } finally {
      await chargement.destroy();
    }
  }
  window.LecturePdf = { lire };
})();
