# Bundle Size Budget

Chunks are split via `build.rollupOptions.output.manualChunks` in `vite.config.ts`.
The gzip limits are maintained in [`bundle-budget.json`](../bundle-budget.json)
and enforced against `dist/assets` by `pnpm run check:bundle`. CI runs this
check immediately after the build in the same job, so every change is checked
against the freshly generated assets. Sizes use decimal kB (1 kB = 1,000 bytes);
the check reports gzip size, budget, and remaining headroom after a build.

## Raising a budget intentionally

If a necessary change pushes a chunk over its limit, first run
`pnpm run build && pnpm run check:bundle` and inspect the reported gzip sizes.
Update only the affected chunk's byte limit in `bundle-budget.json`, and include
a brief justification in the same change describing why the added bundle weight
is necessary and how it was kept minimal. Do not raise a limit just to make a
failing check pass; preserve the budget's role as a regression guard.

| Chunk | Role | Budget key in [`bundle-budget.json`](../bundle-budget.json) |
| ----- | ---- | ---------------------------------------------------------- |
| `index` | Initial | `index` |
| `vendor-recharts` | Vendor | `vendor-recharts` |
| `vendor-jspdf` | Vendor | `vendor-jspdf` |
| `vendor-framer-motion` | Vendor | `vendor-framer-motion` |
| `Analytics` | Lazy | `Analytics` |
| `AnalyticsCharts` | Lazy | `AnalyticsCharts` |
| `Notification` | Lazy | `Notification` |
| `es` | Lazy | `es` |

## Lazy-loading strategy

### i18n message catalogs

Only the English (`en`) fallback catalog is bundled statically in the `index`
chunk. Non-English catalogs (such as `src/i18n/es.ts`) are loaded on demand via
dynamic `import()` in `src/i18n/translate.ts` (`loadCatalog`), emitting a
separate lazy chunk per locale (e.g. `es-<hash>.js`). `LanguageSelector`
preloads non-English catalogs on hover/focus, and `LocaleProvider` renders
English until the selected catalog resolves.

### Analytics charts

`src/pages/Analytics.tsx` is itself a lazy route (via `React.lazy` in `App.tsx`).
Within it, all recharts JSX lives in `src/pages/AnalyticsCharts.tsx`, which is
also loaded via `React.lazy` + `Suspense`. This keeps the `vendor-recharts` chunk
off the eager path: recharts is never fetched until the Analytics page is visited
**and** the chart islands are rendered.

Each chart island (`section="performance"`, `section="donut"`, `section="team"`)
is a prop-driven branch inside `AnalyticsCharts`. All three share a single dynamic
import so the recharts vendor chunk is only fetched once.
