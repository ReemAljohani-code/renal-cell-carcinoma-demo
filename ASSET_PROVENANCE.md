# Kidney gross specimen asset

Original StagePath Blender geometry, authored 17 October 2026. No downloaded or
generated-provider mesh is used. The Blender source and runtime GLB are produced
by `assets/blender/generate_kidney.py` with Blender 5.2.2 LTS.

## Runtime contract

- Asset: `public/models/kidney.glb`.
- Profile: `renal-cell-carcinoma`.
- World coordinates: **Y superior, Z anterior**, exported with `export_yup=False`.
- Calibration: **30 mm per unit**; the unexpanded renal long axis is 120 mm.
- Suggested view: `[0.55, 0.65, 11]`; focus: `[-0.15, 0.28, 0]`.
- The default should be **opened/section**. Whole mode closes the anterior renal
  surface and the opened anterior walls of the renal vein and vena cava. A
  kidney-confined lesion is naturally concealed under the intact renal surface.
- Every mesh has `sp_role`, `sp_id`, `sp_label`, `sp_profiles`. Conditional meshes
  also have `sp_mode` and/or comma-separated `sp_stages`. Sparse label anchors use
  world-space `sp_label_point`; outer capsule and closed veins use `sp_outer`.
- There is a finding in each of the eight categories in both viewing modes.
  The parent loader selects a single category/mode, so unused stage geometry is
  excluded from the rendered specimen.

## What is modelled

The opened organ has a solid coronal cut face, a cortical rim, renal columns,
softly rounded, radially striated medullary pyramids, recessed sinus fat and a
continuous branching collecting system. Medullary margins blend into the cut
cortex instead of forming raised, sharply outlined triangular wedges. The
collecting wall is fused before a communicating lumen and coronal opening are
cut; each calyx keeps its individual metadata ID. The sinus is recessed, with
the papillary tips extending toward the thin-walled collecting cups.
The renal vein is anterior to the artery; the pelvis and ureter are posterior.
Vessel calibers taper subtly, with softened curvature and subdued tissue color.
The capsule has restrained moist highlights, and the perirenal fat envelope
varies in width and relief rather than forming a uniform yellow ring.
Perirenal fat, a thin fascial boundary, a crescentic adrenal, aorta, IVC and a
diaphragm landmark provide context. The largest confined masses expand the
renal envelope and displace the collecting system medially.

The primary is an **illustrative clear-cell RCC gross appearance**, with a
lobulated golden/tan cut face, geographic pale and hemorrhagic areas. Its cut
surface lies in the renal section plane; it is not a spherical marker placed
on the front of the organ. Other RCC subtypes can have different gross colors.

| Category | Modelled example |
| --- | --- |
| pT1a | 30 mm long-axis primary within the kidney |
| pT1b | 55 mm long-axis primary within the kidney |
| pT2a | 85 mm long-axis primary within an expanded intact renal envelope |
| pT2b | 110 mm long-axis primary within an expanded intact renal envelope |
| pT3a | Continuous primary-to-renal-vein tumor extension |
| pT3b | Continuous venous extension into the IVC below the diaphragm |
| pT3c | Continuous venous extension into the IVC above the diaphragm |
| pT4 | Continuous primary extension into the ipsilateral adrenal |

These are separate representative scenarios, not a model of an individual
patient's progression. The images do not establish pT from gross appearance;
actual classification requires the applicable pathologic assessment. Not every
alternative qualifying criterion is simultaneously depicted. In particular,
the pT3c example uses extension above the diaphragm, not caval-wall invasion,
and the pT4 adrenal lesion is contiguous rather than a separate metastasis.

## Source verification

- [CAP Kidney Resection 4.3.0.0, June 2026, AJCC 8](https://www.cap.org/wp-content/uploads/2026/06/Kidney_4.3.0.0.REL_CAPCP.pdf?download=true):
  size/confinement criteria, venous extension and direct adrenal invasion,
  pp. 8–9 and explanatory note D. Checked 17 October 2026.
- [NCBI Bookshelf, Anatomy, Abdomen and Pelvis: Kidneys](https://www.ncbi.nlm.nih.gov/sites/books/NBK482385/):
  renal cortex, medulla, pyramids, sinus and hilar relationships. Checked
  17 October 2026.
- [Educational Case: Renal Cell and Urothelial Carcinoma](https://pmc.ncbi.nlm.nih.gov/articles/PMC8851164/):
  clear-cell gross yellow coloration and heterogeneous hemorrhagic/necrotic
  appearance. Checked 17 October 2026.

All mesh geometry, original surface variation and vertex colors are original
StagePath work. References inform anatomy and category criteria; no source
figures or textures are copied.

## Verification and limitations

The generation script exports a GLB with baked vertex colors and glTF-compatible
PBR materials, then renders pT1a section, pT2b section, pT3c section, pT4 section
and pT1a whole previews to `/tmp/stagepath-kidney-*.png`. Normals are recalculated
and coincident pole vertices are welded. The final asset is checked for finite
coordinates and per-category/per-mode anatomy/finding coverage by the runtime
integration checks.

Final GLB checked 26 October 2026: 9,015,900 bytes; 121 meshes; 329,214 triangles across all alternatives. All 16 combinations
of eight categories and two modes have unique active IDs, finite position
coordinates, anatomy and finding meshes. All finding position arrays were
compared with the prior asset and remain exactly unchanged, including calibrated
confined masses and all venous/adrenal extension routes. Five Blender renders
were inspected before and after the refinement. Baseline files are in
`/tmp/stagepath-kidney-baseline`; the audit is
`/tmp/stagepath-kidney-natural-audit.json`. SHA-256:
`9a1b0998ed7404633d4ceb541a3c92a9f3090c9aca985587abd42d8206fbca7b`.

This is a designed teaching specimen, not a scan or photogrammetry. Organ
variants, collecting-system branches and fat are simplified. The pale tumor
boundary is a visual depiction of compressed tissue, not proof of an intact
capsule or of confinement. Gross color does not establish tumor subtype or
grade. Formal medical review remains pending.

## Interactive size view

The browser blends the four authored confined specimens over 0.1–11 cm; the primary tumor and compressed tissue rim change continuously with the surrounding renal envelope. The remeshed collecting system uses its canonical open walls with a smooth medial displacement. Values are displayed in centimeters; internal geometry retains millimeter calibration. Invasion examples remain distinct authored scenarios. This does not simulate biological growth or establish invasion from overlap.
