# gabfarmarcondes.github.io

Personal portfolio of Gabriel Farias Marcondes — machine learning engineering for physiological signals.

Live at **https://gabfarmarcondes.github.io**

## Stack

- [Astro](https://astro.build) (static site)
- [Three.js](https://threejs.org) for the dotted body (custom point shader)
- [GSAP](https://gsap.com) for camera and panel animations
- GitHub Actions → GitHub Pages

## Run locally

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # static output in dist/
```

## Where things live

| What | File |
|---|---|
| Projects (title, organs, signals, repo, status) | `src/data/projects.ts` |
| Body shape and organs (SDF + Poisson sampling) | `scripts/generate-body.mjs` → `src/data/body.json` (`npm run body`) |
| Hero: points, hover, focus, popup | `src/scripts/hero.ts` |
| Header monitor traces | `src/scripts/monitor.ts` |
| Synthetic signals (ECG, EEG, EOG, EMG, respiration) | `src/scripts/signals.ts` |
| Cursor with trail | `src/scripts/cursor.ts` |
| Home page | `src/pages/index.astro` |
| Project pages (shared template for now) | `src/pages/projects/[slug].astro` |

## Adding a project

Add an entry to `src/data/projects.ts`. If it lists organs, it appears in that organ's popup on the body; it always appears in the project list and gets a page at `/projects/<slug>/`.
