# Recette · Foof Houn · L’Observatoire

Références de départ sur `main` · Foof `ff1668d`, Kobe `dafe92b`, Samoth `3aa4191`, RPG Connect `515409b` et Encounter `bbbcbcc`.

| Contrôle | Résultat |
|---|---|
| `npm test` dans Foof | 20 tests réussis, dont verdicts, résultats multicibles, coût unique, sauvegardes V1 et révisions de tour obsolètes ou répétées. |
| Combat à 1180 × 820 dans Chromium et WebKit | Trait de feu touché, raté et critique, reprise après rechargement, annulation et double soumission. Ruban avant FX, nouveau résultat prioritaire et réduction des animations. Boule de feu avec échec, réussite et immunité à 0 dégât. Quatre réactions visibles. |
| Sorts et effets dans Chromium et WebKit | Fouet mental avec emplacement de niveau 3 et deux cibles, Piqûre mentale, Sommeil, maintien et interruption du Regard, Télékinésiste, Bouclier, Contresort, Absorption et concentration après perte de PV temporaires. |
| Table Libre avec les interfaces de Foof et d’Encounter et le serveur RPG Connect locaux | Invitation, liaison à `cc-foof-houn`, Groupe, initiative et validation MJ, ouverture de combat, coupure, reconnexion sans régénération, réception du signal de fin et maintien du tour actif chez le MJ. Seul le total d’initiative est partagé. |
| `npm test` dans RPG Connect | 14 tests réussis. |
| `npm test` dans Encounter | 365 réussis sur 366. L’échec sur les branches de référence concerne la divergence du module partagé `rpg-combat-effects-client.js` entre Zéphyr et Samoth. |
| Cache PWA | Installation locale et remplacement de l’ancien cache dans Chromium et WebKit avec une URL sous `/Foof/dist/`. La migration conserve les PV et les notes V1 et charge le composant corrigé hors ligne. |
| GitHub Pages | La version publique de départ sert encore le composant tronqué sous `/Foof/dist/`. Le chargement de la version corrigée sur le site public reste à confirmer après publication. |

## Parcours rapides

- **Attaque avec cible active** · une pression sur Trait de feu lance le d20, une pression sur Raté, Touché ou Critique confirme. Le total, le détail du d20 et la cible sont dans le même dialogue. Sans cible active, Foof utilise « Cible annoncée » et laisse la cible modifiable dans ce dialogue, sans relancer le d20.
- **Sort de zone** · Boule de feu et Mains brûlantes proposent le niveau et les compteurs d’échecs, de réussites et d’immunités dans le même dialogue. Le détail par cible permet de préciser les noms et les défenses.
- **Dés physiques** · le bouton Jet à côté de la cible permet de préparer le d20, le mode de jet ou le bâton à deux mains. L’option s’applique au prochain jet d’attaque.
- Chromium tactile à 1180 × 820 · sélection directe d’une cible connue, verdict direct après reprise du jet, annulation, changement de cible sans nouveau d20, trois compteurs de Boule de feu, cibles nommées, Fouet surclassé, Piqûre et maintien du Regard.

## Captures à 1180 × 820

- [Confirmation de Trait de feu](../../docs/recette/confirmation-touche-1180x820.webp)
- [Compteurs de Boule de feu](../../docs/recette/compteurs-boule-1180x820.webp)
- [Combat](../../docs/recette/combat-1180x820.webp)
- [Grimoire](../../docs/recette/grimoire-1180x820.webp)
- [Boule de feu multicible](../../docs/recette/resultat-multicible-1180x820.webp)

## Contrôles sur iPad Air 5 physique

- Ouvrir depuis Safari puis depuis l’icône d’écran d’accueil en paysage. Contrôler les marges, les quatre réactions, le clavier de recherche et les dialogues de résolution.
- Installer depuis la version publique, relancer après publication du correctif et vérifier le redémarrage sans réseau avec une sauvegarde V1.
- Rejouer Trait de feu avec le réglage iPad de réduction des animations. Tester la reconnexion à l’instance RPG Connect utilisée en partie après une mise en veille.

## Source du profil

Fiche « Foof Houn 8.pdf », page 1 pour l’état et les compétences, page 2 pour inventaire et aptitudes, page 3 pour le grimoire. Les valeurs d’incantation, les coches ambiguës et le don sont documentés dans le README.
