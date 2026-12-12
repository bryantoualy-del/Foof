# Foof Houn · L’Observatoire

Companion D&D 5e 2014 de Foof Houn, magicien de niveau 8 (École de l’enchantement). Interface française optimisée pour iPad en paysage, jouable hors ligne après le premier chargement. Portrait, fond et emblème créés pour Foof.

[Ouvrir l’Observatoire](https://foof-houn-observatoire.bryantoualy.chatgpt.site)

## Démarrage

```sh
npm test
npm start
```

Ouvrir http://localhost:8080. Source sans compilation dans `dist/`. En ligne, servir ce répertoire sur HTTPS avec le type MIME JavaScript pour les modules. Dans Safari sur iPad, ouvrir la page, toucher Partager puis Sur l’écran d’accueil. Charger une première fois sur le réseau. Les sauvegardes sont stockées dans le navigateur, par origine.

## Organisation

| Fichier | Responsabilité |
|---|---|
| `dist/catalogue.js` | Caractéristiques, maîtrises, inventaire initial et règles des 18 sorts. Ajouter une entrée de catalogue, un traitement dédié dans le moteur si nécessaire et le vérifier dans les tests. |
| `dist/moteur.js` | Transitions atomiques, économie d’action, jets, effet/concentration, emplacements, repos et persistance. |
| `dist/connect.js` | Client WebSocket V1 en Table Libre V5, invitations, projection publique, reçus, reconnexion et révisions MJ. |
| `dist/app.js` | Écrans, dialogues et séquence de résolution visuelle. |
| `dist/service-worker.js` | Shell hors ligne. Mettre à jour la version du cache quand les fichiers ou leurs noms changent. |

## Jeu et réseau

Le moteur suit les règles 5e 2014, Xanathar et Tasha. À la table, la source d’autorité pour les conséquences externes reste la décision du MJ. Foof peut entrer un résultat confirmé ou calculer localement un JdS avec le modificateur de sa cible. Une entrée dans les effets peut être terminée à la demande du MJ.

Le Companion accepte une invitation `RPGCONNECT|wss://…|SALLE|foof-houn|JETON` en Table Libre. Le serveur doit enregistrer `foof-houn` et autoriser l’origine HTTPS du site si son filtre d’origines est configuré. Encounter doit exposer le participant `cc-foof-houn` et le modèle `pj-foof-houn`. Déployer le serveur avant le client MJ. Le serveur embarqué historique d’Encounter n’implémente pas Table Libre V5 ; utiliser le serveur RPG Connect dédié déjà documenté par Encounter.

État tactique partagé : PV, PV temporaires, CA, états, présence d’une concentration et économie d’action. Événements : proposition d’initiative et demande de fin de tour. La bibliothèque et les PV ennemis privés restent sous contrôle MJ. Le client conserve seulement l’invitation dans la session du navigateur. Les effets externes, résultats, dégâts, emplacements, notes et inventaire restent locaux sous cette politique. Télékinésiste, Sommeil, Charme instinctif, les restrictions de Fouet mental et les autres effets externes sont annoncés au MJ pour application à la table.

## Décisions et limites

- INT est la caractéristique d’incantation. Sauvegardes maîtrisées : INT et SAG, conformément aux valeurs de la fiche. Le profil démarre à 42 PV et CA 10. Les coches ambiguës d’armure, fatigue ou JdS contre la mort ne créent pas d’état de départ. Le bâton est une arme polyvalente de corps à corps. Les cinq compétences chiffrées ont été conservées.
- Télékinésiste demande de confirmer la caractéristique augmentée et la portée de Main de mage dans les réglages. Le lecteur ne peut pas inférer ces deux éléments.
- Les distances, lignes de vue, résistances des ennemis, évènements déclencheurs, actions des cibles et fins d’effets externes sont confirmés manuellement. Un marqueur de statut apparaît dans le suivi local. Les déclencheurs réseau spécialisés du mode Guidé ne sont pas implémentés.
- Les FX utilisent CSS, l’emblème et les icônes de dégâts de l’écosystème. Réduction via Personnage · Réglages ou la préférence système.
- Code d’intégration de référence : `bryantoualy-del/RPG-Connect`, `Encounter`, `Brackmard` et `Kobe`. Polices Inter et Cormorant Garamond sous SIL OFL 1.1. Règles des sorts résumées pour l’interface 5e 2014, Xanathar et Tasha.

Voir `dist/documentation/GUIDE.md` et `dist/documentation/RECETTE.md`.
