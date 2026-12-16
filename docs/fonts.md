# Fonts (plan §6: two role-locked faces, recorded name + licence + subset)

Self-hosted via Fontsource npm packages (bundled at build; no third-party runtime requests):

| Role | Face | Package (exact-pinned) | Licence |
|---|---|---|---|
| All UI text + numbers (tabular numerals via `font-variant-numeric`) | Inter Variable | `@fontsource-variable/inter@5.3.2` | SIL OFL 1.1 (package `LICENSE` file) |
| Wordmark + headings only | Playfair Display Variable | `@fontsource-variable/playfair-display@5.3.1` | SIL OFL 1.1 (package `LICENSE` file) |

Subsets: the default Fontsource imports reference all standard subsets, so Vite emits
11 woff2 files (~308 KB in `dist/`); browsers download only the unicode-range faces
they actually use. No silent substitution: changing a face means updating this file
in the same change.
