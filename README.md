# fabsio

Static review site for a fab-phase litho forecast: annual scanner installs (EUV Low-NA,
EUV High-NA, ArFi), EUV installed base by generation and company, capacity by company,
a searchable table of fab phases, a history check against reported units, and a method page.

This repository holds **code only**. The model outputs it reads are private and are not
committed here (see `.gitignore`).

## Build

Python 3, standard library only (PyYAML is optional: if present, a short table of engine
assumptions is added to the method page).

```
python3 tools/build_site.py \
    --exports     <folder with v3_*.csv model exports> \
    --registry    <folder with fab_phases_*.csv> \
    --assumptions <optional folder with engine_*.yaml> \
    --out         <output>/index.html
```

All four arguments have defaults for the author's working copy. The output is a single
self-contained `index.html`: data, CSS and JS are inlined, there are no external requests
(no CDN, no web fonts), so it can be opened from disk or served as a static file. Re-run the
script after the model changes; everything on the page is regenerated from the inputs.

## Inputs read

| File | Used for |
|---|---|
| `v3_annual.csv` | annual installs by tool type and basis (tracked, untracked, total) |
| `v3_asml_reconciliation.csv` | quarterly fit of installs to reported units; history/forecast split |
| `v3_euv_installed_base.csv` | installs, year-end base and upgrade-eligible base by company and generation |
| `v3_phase_quarterly.csv` | per-phase quarterly installs and capacity |
| `v3_phase_map.csv` | per-phase tool-intensity node and capacity basis |
| `fab_phases_*.csv` | registry: status, timing, peak capacity, notes |

Source names in registry notes are replaced with neutral labels ("seed A", "seed B") at build time.

## Layout

```
tools/build_site.py     generator
site_src/template.html  page shell (placeholders for CSS, data and JS)
site_src/styles.css     light and dark themes, responsive layout
site_src/charts.js      hand-rolled SVG stacked-column and line charts with tooltips
site_src/app.js         tabs, KPI tiles, tables, phase detail, method text
```
