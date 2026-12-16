# Fonts (plan §6: two role-locked faces, recorded name + licence + subset)

Self-hosted via Fontsource npm packages (bundled at build; no third-party runtime requests):

| Role | Face | Package (exact-pinned) | Licence |
|---|---|---|---|
| All UI text + numbers (tabular numerals via `font-variant-numeric`) | Inter Variable | `@fontsource-variable/inter@5.3.2` | SIL Open Font License 1.1 (see `node_modules/@fontsource-variable/inter/LICENSE` at install; OFL text upstream) |
| Wordmark + headings only | Playfair Display Variable | `@fontsource-variable/playfair-display@5.3.1` | SIL Open Font License 1.1 (see `node_modules/@fontsource-variable/playfair-display/LICENSE` at install; OFL text upstream) |

Subsets: Fontsource variable packages ship the standard unicode-range subsets
(incl. latin) as woff2; Astro/Vite bundles only the subsets the CSS references.
No silent substitution: changing a face means updating this file in the same change.
