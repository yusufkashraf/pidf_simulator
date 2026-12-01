# PIDF Lab

An interactive, physics-based PIDF tuning simulator for robotic mechanisms, running
entirely in the browser. Six mechanisms (flywheel, linear slide, arm, turret, intake,
drivetrain) are driven by a brushed-DC motor model with a real discrete PIDF controller,
so gains can be tuned live and the resulting motion, current, voltage and metrics are
simulated rather than faked.

It is a static web app: React + TypeScript built with Vite. There is no backend, no
database and no login.

## Run it locally in VS Code

1. Install [Node.js](https://nodejs.org/) 18+ (or [Bun](https://bun.sh/)).
2. Open this folder in VS Code (`File → Open Folder…`).
3. Open a terminal (`Terminal → New Terminal`) and run:

   ```bash
   npm install
   npm run dev
   ```

   If you have Bun, `bun install && bun run dev` is equivalent and uses `bun.lock`.

4. Open <http://127.0.0.1:5173/> in your browser.

No VS Code extensions are required. Edits to files under `src/` reload the page
automatically while the dev server is running.

## Build a static bundle

```bash
npm run build     # type-checks, then writes dist/
npm run preview   # serves the built bundle at http://127.0.0.1:4173/
```

`dist/` is a plain folder of HTML/CSS/JS — it can be dropped on any static host.
`vite.config.ts` uses a relative `base`, so the same build works at a domain root or
under a sub-path such as `username.github.io/pidf_simulator/`.

## Let other people use it

Because the app is fully static, hosting it is just publishing `dist/`.

### GitHub Pages (workflow included)

`.github/workflows/deploy.yml` builds the app and publishes it on every push to `main`.
One-time setup:

1. Push the repository to GitHub.
2. On GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Push to `main` (or run the workflow manually from the **Actions** tab).
4. The app goes live at `https://<your-user>.github.io/pidf_simulator/`.

GitHub Pages on a private repository requires a paid GitHub plan; on a public
repository it is free. After the first successful run the URL is shown on the
workflow run and under **Settings → Pages**.

### Other hosts

Any static host works with the same settings — build command `npm run build`,
publish directory `dist`, no environment variables:

- **Netlify / Vercel / Cloudflare Pages**: import the GitHub repo and use
  `npm run build` → `dist`.
- **Drag and drop**: run `npm run build` and drop the `dist` folder onto
  Netlify Drop or any web server.

## Project layout

```
src/sim/            physics, DC motor model, PIDF controller, motion profile,
                    metrics, and the six mechanism models
src/hooks/          simulation loop wiring
src/components/     panel UI, SVG schematics, uPlot chart
scripts/validate.ts headless physics/controller checks (bun run scripts/validate.ts)
```

Simulation is fixed-step at 1 ms and independent of the UI, so results are
deterministic and reproducible for a given set of parameters.
