# Box Inspect

🌐 **[Landing page and live demo](https://hebus.github.io/box-inspect/)**

Chrome extension (Manifest V3) that adds a box inspector to any page, inspired by the "Inspect" toggle on [fluidfunctionalism.com](https://www.fluidfunctionalism.com/docs/surfaces).

## Features

- Guides along the edges of the hovered element, content fill.
- Padding and gap (flex/grid) bands with their values in px.
- Pixel rulers along the top and left of the window.
- Tooltip: tag or `data-slot`, `display`, size, padding, margin, gap, z-index (when set), and for text: font, line height, weight (variable axes included), letter spacing, color.
- **Click** to freeze the preview, click again to release it.
- **Alt + hover** (on a frozen element): distance rulers in px between the frozen element and the hovered one, Figma-style.
- The overlay is isolated in a Shadow DOM.

## Installation

1. Clone this repository.
2. Open `chrome://extensions` and turn on Developer mode.
3. Click "Load unpacked" and select the repository folder.

## Usage

- Toolbar icon or `Alt+Shift+I`: toggle on / off.
- Click: freeze / release the preview.
- Hold `Alt` + hover another element (with a frozen preview): shows the distance between the two elements. Releasing `Alt` hides the rulers.
- `Esc`: releases the frozen preview, then turns the inspector off.

## Limitations

- Cross-origin iframes can't be inspected.
- On an arbitrary page, the rulers start from the window edges.

## Landing page

The `site/` folder contains the GitHub Pages site (deployed by `.github/workflows/pages.yml` on every push to `main`). The live demo loads the real `content.js`, copied into the site at deploy time. To view it locally: `cp content.js site/content.js && python -m http.server -d site`.

## License

MIT. The icon is derived from [Phosphor Icons](https://phosphoricons.com) (`selection`, duotone variant), MIT licensed.
