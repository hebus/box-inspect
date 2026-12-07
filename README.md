# Box Inspect

🌐 **[Page de présentation et démo en direct](https://hebus.github.io/box-inspect/)**

Extension Chrome (Manifest V3) qui ajoute un inspecteur de boîte à n'importe quelle page, inspiré du toggle « Inspect » de [fluidfunctionalism.com](https://www.fluidfunctionalism.com/docs/surfaces).

## Fonctionnalités

- Guides aux bords de l'élément survolé, remplissage du contenu.
- Bandes de padding et de gap (flex/grid) avec leurs valeurs en px.
- Règles graduées en px en haut et à gauche de la fenêtre.
- Tooltip : tag ou `data-slot`, `display`, taille, padding, marge, gap, z-index (s'il est défini), et pour le texte : police, interlignage, graisse (axes variables inclus), espacement des lettres, couleur.
- **Clic** pour figer l'aperçu, re-clic pour le libérer.
- **Alt + survol** (sur un élément figé) : réglettes de distance en px entre l'élément figé et l'élément survolé, façon Figma.
- L'overlay est isolé dans un Shadow DOM.

## Installation

1. Cloner ce dépôt.
2. Ouvrir `chrome://extensions` et activer le mode développeur.
3. « Charger l'extension non empaquetée » et sélectionner le dossier du dépôt.

## Utilisation

- Icône de la barre d'outils ou `Alt+Shift+I` : activer / désactiver.
- Clic : figer / libérer l'aperçu.
- `Alt` maintenu + survol d'un autre élément (aperçu figé) : affiche la distance entre les deux éléments. Relâcher `Alt` masque les réglettes.
- `Échap` : libère l'aperçu figé, puis désactive l'inspecteur.

## Limites

- Les iframes d'un autre domaine ne sont pas inspectables.
- Sur une page quelconque, les règles partent des bords de la fenêtre.

## Site de présentation

Le dossier `site/` contient la page GitHub Pages (déployée par `.github/workflows/pages.yml` à chaque push sur `main`). La démo en direct charge le vrai `content.js`, copié dans le site au moment du déploiement. Pour la voir en local : `cp content.js site/content.js && python -m http.server -d site`.

## Licence

MIT. L'icône est dérivée de [Phosphor Icons](https://phosphoricons.com) (`selection`, variante duotone), sous licence MIT.
