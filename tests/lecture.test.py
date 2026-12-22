"""Rejoue les formules Sources.Lecture et Sources.Lecture_detail sur des fiches fictives.
Lancer : python3 tests/lecture.test.py <schema.json> (même fichier que schema.test.py)."""
import json, sys, textwrap
from datetime import datetime, timedelta
from itertools import count
from types import SimpleNamespace as Ligne
s = json.load(open(sys.argv[1]))
colonnes = {c['id']: c for t in s['TABLES'] if t['id'] == 'Sources' for c in t['colonnes']}
maintenant = datetime(2026, 12, 22, 19)
def calculer(colonne, source, fiches):
    contexte = {'rec': Ligne(id=1, **source), 'NOW': lambda: maintenant, 'Fiches_veille': Ligne(lookupRecords=lambda Source: fiches),
                'Textes': Ligne(lookupOne=lambda Fiche: Ligne(Texte=Fiche))}
    exec('def f():\n' + textwrap.indent(colonnes[colonne]['formule'].replace('$', 'rec.'), '  '), contexte)
    return contexte['f']()
numeros = count()
def fiche(origine='Page', extrait='', heures=5, voie='Flux', page=''):
    # l'identifiant fictif d'une fiche est le texte de sa page
    return Ligne(id=page or f'Page {next(numeros)}', Origine_texte=origine, Extrait=extrait, Voie_entree=voie, Collecte_le=maintenant - timedelta(hours=heures))
ok = ko = 0
def verif(message, attendu, fiches, contenu='', detail=None, **source):
    global ok, ko
    source = {'Active': True, 'Mode_collecte': 'Flux RSS', 'Contenu_a_lire': contenu, **source}
    obtenu = calculer('Lecture', source, fiches)
    juste = obtenu == attendu and (not obtenu or obtenu in colonnes['Lecture']['choix']) and detail in (None, calculer('Lecture_detail', source, fiches))
    if juste: ok += 1
    else: ko += 1; print('ÉCHEC', message, ':', obtenu, '|', calculer('Lecture_detail', source, fiches))
pages = lambda n: [fiche() for _ in range(n)]
distincts = lambda n: [fiche('Flux', f'Résumé {i}') for i in range(n)]
verif('pages lues', 'Bien lue', pages(9) + distincts(1), detail='Texte complet : 9 sur 10')
verif('aucune page', 'Texte jamais obtenu', distincts(5), detail='Texte complet : 0 sur 5')
verif('peu de pages', 'Texte souvent absent', pages(2) + distincts(5))
verif('même résumé', 'Même contenu répété', pages(9) + [fiche('Flux', 'La collection')] * 3, detail='Texte complet : 9 sur 12 ; même contenu : 3 fiches')
verif('même résumé, mais pages lues', 'Bien lue', [fiche('Page', 'La collection') for _ in range(6)])
verif('même page partout (bandeau, page d\'erreur)', 'Même contenu répété', [fiche(page='Activez JavaScript')] * 5)
verif('résumé voulu', 'Résumé seulement', distincts(5), 'Résumé du flux')
verif('résumé voulu mais absent', 'Résumé absent', [fiche('')] * 5, 'Résumé du flux')
verif('à la main', 'À la main', [fiche('Flux', 'La collection')] * 5, 'À la main')
verif('trop peu', 'Trop peu de fiches', distincts(2))
verif('aucune fiche', 'Trop peu de fiches', [], detail='')
verif('fiches trop récentes ou ajoutées par une personne', 'Trop peu de fiches', [fiche('', heures=0)] * 5 + [fiche('', voie='Formulaire')] * 5)
verif('seules les vingt dernières comptent', 'Bien lue', [fiche('', heures=100)] * 40 + pages(20), detail='Texte complet : 20 sur 20')
verif('source inactive', '', distincts(5), Active=False, detail='')
verif('suivi manuel', '', distincts(5), Mode_collecte='Manuel')
print(ok, 'réussis,', ko, 'échecs')
