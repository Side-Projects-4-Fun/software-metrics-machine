# VitePress Cypress E2E

Browser-level checks for the documentation site. Mermaid renders its diagrams at runtime as SVG, so it must run in a
real browser with the VitePress dev server — jsdom, Vitest, or Jest cannot verify SVG layout or Vite dependency
prebundling.

The suite boots `vitepress dev` on a dedicated port and runs Cypress in Chrome for Testing against
`/software-metrics-machine/what-is-smm.html`, asserting the flowchart renders an SVG with nodes, links, and labels.

## Running

```bash
pnpm --filter @smmachine/vitepress cy:run
pnpm --filter @smmachine/vitepress cy:run cypress/e2e/mermaid.cy.ts
pnpm docs:e2e # from the repository root
```

Interactive run against your own dev server:

```bash
pnpm --filter @smmachine/vitepress dev
pnpm --filter @smmachine/vitepress cy:open
```

## Browser

`cypress.config.ts` defaults to Chrome for Testing. Browser resolution order in `cypress/support/run-e2e.mjs`:

1. `E2E_CHROME_PATH` — explicit Chrome for Testing binary
2. `E2E_BROWSER` — any browser Cypress knows (`chrome`, `firefox`, …) or a path
3. `tmp/chrome/default-browser-path` — written by `cy:install-browser` (shared with the webapp suite)
4. `defaultBrowser` from `cypress.config.ts`

Install the Cypress binary and Chrome for Testing once on a fresh clone:

```bash
pnpm --filter @smmachine/vitepress exec cypress install
pnpm --filter @smmachine/vitepress cy:install-browser
```

The test fails on any uncaught browser error, missing SVG, empty bounding box, missing nodes/links, or missing
diagram labels.
