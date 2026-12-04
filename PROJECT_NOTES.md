# ChillGuard Project Notes

## Phase 1 — Foundation (Completed & Verified)
- **Project Location:** `D:\innovexnitte\chillguard` (Next.js 16.5.0 App Router, TypeScript, Tailwind CSS)
- **Decisions Made:**
  - Strict separation of pure domain logic under `src/lib/` (no React imports) and configuration under `src/config/`.
  - Fixed ISO anchor timestamps (`DEMO_ANCHOR_DEPARTURE_ISO` and `DEMO_INITIAL_SIM_TIME_ISO`) used for initial state plus `useSyncExternalStore` hydration check and server-safe storage fallback so SSR and client hydration remain 100% deterministic with zero hydration warnings.
  - Enabled `experimental.turbopackPluginRuntimeStrategy: "forceWorkerThreads"` in `next.config.ts` to prevent Windows loopback `EACCES` errors during Turbopack CSS compilation.
  - All API secrets stay strictly in `.env.local` (created empty) and `.gitignore` preserves `.env.example` while ignoring `.env.local`.
- **Pages Working:** Command Centre (seeded shipments table + KPIs), Shipment Twin (Phase 1 config preview), Future Engine (Phase 3 preview), Decision Centre (Phase 4 weights preview), Social Impact (Phase 5 Measured vs Simulated preview), Data & Audit (source status, ASSUMED commodity/economic tables, future `Observation` sensor card), plus 6-step Demo Guide drawer and working TopBar sim clock.
- **Verified Checks:** `npm run lint` (0 errors), `npm run build` (clean), browser test across all 6 screens + sim clock + Demo Guide at `http://localhost:3000` (0 console errors, 0 hydration warnings).
- **Next Step:** Phase 2 — Live Data (`/api/weather`, `/api/prices`, `/api/routing`), Shelf-life TTQ + 200-run Monte Carlo engine, Virtual IoT Simulator, validation layer, Command Centre & Shipment Twin screens, and Vitest formula tests.
