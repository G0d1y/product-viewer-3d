# product-viewer-3d

[![Tests](https://github.com/G0d1y/product-viewer-3d/actions/workflows/tests.yml/badge.svg)](https://github.com/G0d1y/product-viewer-3d/actions/workflows/tests.yml)

Show a product in 3D on any website with one HTML tag. The visitor turns it with the mouse, a finger or the keyboard.

**[Try it live](https://g0d1y.github.io/product-viewer-3d/)**

[![A mug that you can turn](docs/demo.png)](https://g0d1y.github.io/product-viewer-3d/)

```html
<script type="module" src="/product-viewer/product-viewer.js"></script>

<product-viewer src="mug.glb" poster="mug.png" alt="A blue mug" auto-rotate></product-viewer>
```

## Use it

Run `npm install && npm run build` and copy everything in `dist` to one folder of your site. The two JavaScript files must stay together.

| Attribute | What it does |
|---|---|
| `src` | Address of the GLB file. Meshopt compression works, Draco does not |
| `poster` | Picture until the model is ready, and when 3D is not possible |
| `alt` | Description for screen readers |
| `auto-rotate` | Turns slowly until the visitor touches it. Off when the visitor's system asks for less motion |
| `background` | Any CSS background. Transparent by default |

Events: `load` and `error`. Size and shape come from your own CSS; the default is a square. Messages are in Persian inside `lang="fa"`, otherwise in English.

If the model is on another domain, that server must allow it with CORS.

## Decisions

- **Small first, heavy later.** The tag itself is 1.7 kB (gzip). Three.js and the rest, 177 kB (gzip), are downloaded only when a viewer comes near the screen.
- **One shared WebGL context.** Browsers allow about 16 per page. All viewers share one hidden renderer and copy their picture to a normal canvas, so a page with twenty products works.
- **It draws only when something changes.** No picture is drawn while nobody turns it or it is off the screen.
- **The page still scrolls.** A finger moving up or down scrolls, sideways turns the product. The wheel comes closer only with Ctrl.
- **Memory is freed when the tag is removed.** The graphics card's memory is not cleaned by JavaScript itself. A test adds and removes viewers and checks that nothing stays.
- **Three.js is inside the package**, so the tag works on a plain HTML page.

## Development

```bash
npm install
npm run dev    # http://127.0.0.1:5080
npm test       # in the Chrome on your computer
```

The sample products are drawn by [demo/make-models.mjs](demo/make-models.mjs), so they are free to use like the rest of the code.

## Known limits

- Speed and battery use are **not yet measured on a real phone**. The phone test runs in an emulated one.
- Models with Draco or KTX2 compression, animation and AR are not supported.
- It is not published on npm yet.

Built with the help of AI (Claude Code).

Licence: [MIT](LICENSE).
