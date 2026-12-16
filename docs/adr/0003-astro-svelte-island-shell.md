# ADR 0003 — Astro static shell + Svelte client-only island

Decided: plan v7 §7. Astro builds the static shell (`site` + `base` + `output:'static'`
for the GitHub Pages project site). The calculator is a Svelte 5 island mounted with
`client:only="svelte"` that self-initializes from the URL codec — no Astro-passed props,
no duplicated static calculator markup. The fallback skeleton and `<noscript>` text are
static Astro-shell markup **outside** the island (a never-mounted client-only component
cannot render its own no-JS fallback) and are removed on mount. All logic lives in pure
`src/lib/` modules that never import framework code; components are thin views.
