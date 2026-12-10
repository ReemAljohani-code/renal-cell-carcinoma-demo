# Renal cell carcinoma demonstration

**Developed by Reem Aljohani.**

[Open the live demonstration](https://reemaljohani-code.github.io/renal-cell-carcinoma-demo/)

A standalone interactive teaching demonstration with an original 3D kidney specimen and eight illustrative pT category scenarios. It opens directly to renal cell carcinoma. Drag the golden tumor horizontally to resize it from 0.1 to 11 cm while confined to the kidney, with a live category update. Type a size in centimeters, use the slider, or use the keyboard-accessible size handle. All three stay synchronized with the tumor. Invasion remains a separate set of category scenarios. Rotate and zoom the specimen, inspect structures, toggle labels and transparency, and switch categories using the buttons or draggable keyboard-accessible handle.

The specimen stays open. The project name, logo, numbered module badge, and header scenario subtitle are omitted; the developer credit appears at the upper right.

Medical and anatomical review remains pending. This is an educational demonstration, not a clinical staging, prognosis, or treatment tool. Its scenarios are illustrative examples and do not cover every qualifying finding. Source metadata and the retained staging edition are visible in the application. CAP and AJCC do not endorse this application.

## Development

Requires Node.js 22+ and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
pnpm build
pnpm test
```

`pnpm build` writes a static site to `docs/`. Relative asset paths allow it to run under a GitHub Pages repository path. Configure GitHub Pages to deploy from the repository's default branch and the `/docs` folder. Commit a rebuilt `docs/` directory when updating the demo.

## Files

- `src/registry/renal.json`: retained renal category examples and source metadata.
- `src/engines/SpatialAnatomy.tsx`: specimen rendering and interaction.
- `public/models/kidney.glb`: original, self-contained anatomical model.
- `assets/blender/generate_kidney.py`: original model generator.
- `ASSET_PROVENANCE.md`: model provenance, calibration and limitations.

The demo is extracted from the existing local project; it does not include the other cancer modules, patient data, accounts, or a backend.
