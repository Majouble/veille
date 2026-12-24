// Document de veille fictif, au format de fetchTable (colonnes), partagé par les tests
const maintenant = Math.floor(Date.now() / 1000);
const L = (...v) => ['L', ...v];
const colonnes = (lignes) => { const t = { id: [] }; for (const l of lignes) for (const k of Object.keys(l)) t[k] = t[k] || []; for (const l of lignes) for (const k of Object.keys(t)) t[k].push(l[k] ?? null); return t; };
const tables = {
  Config: colonnes([
    { id: 1, Cle: 'veille.publics', Valeur: '["Premier degré","Second degré","Enseignement supérieur et recherche","Services déconcentrés"]' },
    { id: 2, Cle: 'veille.liseuse', Valeur: '{"lot_cartes": 3}' },
    { id: 3, Cle: 'veille.texte_integral', Valeur: '"toutes"' }]),
  Axes: colonnes([{ id: 1, Nom: 'Risques majeurs', Actif: true, Ordre: 1 }, { id: 2, Nom: 'Sûreté des établissements', Actif: true, Ordre: 2 }, { id: 3, Nom: 'Cybersécurité', Actif: true, Ordre: 3 }]),
  Tags: colonnes([{ id: 1, Libelle: 'Inondation', Axe: 1, Statut: 'Validé' }, { id: 2, Libelle: 'Intrusion', Axe: 2, Statut: 'Validé' }, { id: 3, Libelle: 'Rançongiciel', Axe: 3, Statut: 'Validé' }, { id: 4, Libelle: 'Exercice', Axe: 2, Statut: 'Proposé' }, { id: 5, Libelle: 'Pirate', Axe: 3, Statut: 'Abandonné', Remplace_par: 3 }, { id: 6, Libelle: 'Divers', Statut: 'Abandonné' }]),
  Sources: colonnes([{ id: 1, Nom: 'Météo-France', Site: 'https://meteofrance.com/rss', Type_source: 'Institutionnel', Licence: 'Licence ouverte', Couvert_CFC: false }, { id: 2, Nom: 'Ouest-France', Site: 'https://www.ouest-france.fr/', Type_source: 'Presse généraliste ou régionale', Licence: 'Droits réservés', Couvert_CFC: true }, { id: 3, Nom: 'ANSSI', Site: 'https://anssi.gouv.fr/', Type_source: 'Institutionnel', Licence: 'Licence ouverte' }]),
  Utilisateurs: colonnes([{ id: 7, Email: 'claire.martin@exemple.gouv.fr', Agent: 7, Axes_suivis: L(1, 2), Axes_referent: L(2), Role_veille: 'Contributeur', Bureau: 'BPGC' }]),
  Lectures: colonnes([{ id: 1, Fiche: 1, Lu_le: maintenant - 3600, Favori: true, Note: 'À reprendre', Propose_newsletter: false },
    { id: 2, Lu_le: maintenant - 7 * 86400, Note: 'Point de départ des non lues : à qualifier' }, { id: 3, Lu_le: maintenant - 7 * 86400, Note: 'Point de départ des non lues : fonds' }]),
  Fiches_veille: colonnes([
    { id: 1, Titre: 'Crues : les écoles de la Somme fermées jeudi', Lien: 'https://meteofrance.com/actu/crues', Lien_normalise: 'https://meteofrance.com/actu/crues', Source: 1, Collecte_le: maintenant - 2 * 3600, Voie_entree: 'Flux', Extrait: 'Vigilance rouge crues sur la Somme.', Statut: 'Retenu', Axe: 1, Axe_file: 1, Nature: 'Opérationnel', Tags: L(1), Publics: L('Premier degré'), Resume: 'Fermeture des écoles de 12 communes.', Commentaire_analyste: 'Bon cas pour le module PPMS.', Texte_disponible: true, Origine_texte: 'Page', Interet: '3 Fort', Usages: L('Newsletter'), Droits: 'Licence ouverte', Diffusion: 'Public' },
    { id: 2, Titre: 'Un collège teste l’alerte intrusion', Lien: 'https://ouest-france.fr/a', Lien_normalise: 'https://ouest-france.fr/a', Source: 2, Collecte_le: maintenant - 5 * 3600, Voie_entree: 'Flux', Extrait: 'Exercice grandeur nature à Rennes.', Confirmation_demandee: true, Question_confirmation: 'Quel axe ?', Confirmation_par_nom: 'Paul Durand', Statut: 'À qualifier', Axe_pressenti: 2, Axe_file: 2, Texte_disponible: true, Origine_texte: 'Flux', Proche_de: 0 },
    { id: 3, Titre: 'Fiche rejetée', Lien: 'https://x.fr/r', Source: 2, Collecte_le: maintenant - 3600, Statut: 'Rejeté', Axe_file: 2 },
    { id: 4, Titre: 'Rançongiciel dans une université', Lien: 'https://anssi.gouv.fr/u', Source: 3, Collecte_le: maintenant - 40 * 86400, Statut: 'Retenu', Axe: 3, Axe_file: 3, Nature: 'Stratégique et analyse', Tags: L(3), Publics: L('Enseignement supérieur et recherche'), Resume: 'Retour d’expérience.' },
    { id: 5, Titre: 'Sans titre (exemple.fr)', Lien: 'https://exemple.fr/s', Source: 0, Collecte_le: maintenant - 600, Statut: 'À qualifier', Voie_entree: 'Formulaire', Signale_par_email: 'claire.martin@exemple.gouv.fr', Axe_file: 0, Pourquoi: 'À regarder' },
    { id: 6, Titre: 'Exercice de sûreté en lycée', Lien: 'https://ouest-france.fr/b', Source: 2, Collecte_le: maintenant - 8 * 3600, Statut: 'À qualifier', Axe_pressenti: 2, Axe_file: 2, Extrait: 'Deuxième exercice.', Proche_de: 2 }]),
};
module.exports = { tables, maintenant };
