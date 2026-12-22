// ===== Nettoyage de la matière envoyée à Albert : puces vides et liens de partage retirés =====
const LIEN_DE_PARTAGE = /^(envoyer (à un ami|par (mail|e-mail|courriel))|partager( (cette page|cet article|l['’]article|la page))?( (sur|par|via) .{1,30})?|imprimer( (la|cette) page| l['’]article)?|copier le lien)$/i;
const nettoyer = (t) => String(t || '').split('\n').filter((l) => {
  const nu = l.replace(/^[\s\-–•·*|]+/, '').trim();
  return !l.trim() || (nu && !LIEN_DE_PARTAGE.test(nu));
}).join('\n').replace(/\n{3,}/g, '\n\n').trim();
// ===== fin du nettoyage =====
