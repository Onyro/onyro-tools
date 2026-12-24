# Onyro Tools

Open source playgrounds that grow plants, anemones and stranger things in your browser.

**[Open the tools at tools.onyro.com](https://tools.onyro.com)**

![Tideglass, a branching reef of fluted anemones](web/pictures/tideglass.webp)

## Take a piece

Point your Claude at this repository and ask for what you want:

> Read AGENTS.md in github.com/Onyro/onyro-tools, then add the Tideglass reef to my three.js scene.

Or copy one tool yourself, with only the files it needs:

```
node take.mjs tideglass ../my-app/onyro
```

## Run it

You need Node 20 or newer and a browser with WebGPU.

```
npm start
```

Then open http://localhost:4990. What you save stays in your browser, and you can download it as a file.

## Licence

[MIT](LICENSE). It stands on generous work by others: see [CREDITS](CREDITS.md).
