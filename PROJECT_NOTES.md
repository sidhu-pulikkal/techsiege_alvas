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
- **Next Step:** Phase 5 — Social Impact (deterministic SAMPLE rescue partners, max-min fair allocation, Jain's fairness index, Measured vs Simulated impact panel, and print/JSON report export).

## Phase 4 — Decision Centre (Completed & Verified)
- **Decisions Made:**
  - Kept `insufficientData` (`<60%` completeness or `>3h` gap) as an explicit `"Human Review Required"` gate rather than hard-blocking all actions, matching Section 8 ("data completeness >= 60% or the action is marked 'human review required'").
  - Built 7 deterministic pure-TypeScript agent modules (`Quality`, `Logistics`, `Market`, `Energy`, `Rescue`, `Risk & Compliance`, `Decision Coordinator`) running 2 rounds with all objections and trade-offs preserved transparently.
- **Files Added / Updated:**
  - Pure `src/lib/`: `agents/shared.ts`, `qualityAgent.ts`, `logisticsAgent.ts`, `marketAgent.ts`, `energyAgent.ts`, `rescueAgent.ts`, `riskComplianceAgent.ts`, `agents/index.ts`, `optimiser.ts`
  - UI & Store: `ApprovalDialog.tsx`, `DecisionCentreScreen.tsx`, `useChillGuardStore.ts` (`weights`, `auditLog`, `recordDecision`), `futureEngine.ts`
  - Tests: `src/lib/__tests__/decisionCentre.test.ts` (3 new tests; total 12 passing Vitest tests)
- **Verified Checks:** `npm test` (`12/12` passed), `npm run lint` (`0` errors), `npm run build` (`clean`), and browser check verified live weight re-ranking, Blocked Scenario E reason, Round 1/2 agent views, mandatory human checks in `ApprovalDialog`, and audit log entry persistence (`0` console/hydration errors).

## Phase 3 — Food Future Engine and Time Machine (Completed & Verified)
- **Decisions Made:**
  - Pre-parsed event windows and ambient series outside the Monte Carlo hot loop in `src/lib/shelfLife.ts`, improving intervention-window sweep speed nearly 20× (`7.1s → 0.38s`) so live parameter sliders remain responsive.
  - Added `src/lib/markets.ts` so fallback & live alternative markets resolve consistently across screens.
- **Files Added / Updated:**
  - Pure `src/lib/`: `futureEngine.ts` (Scenarios A–E, hard constraints, Early Intervention Window, Time Machine counterfactual branching), `markets.ts`
  - UI: `ComparisonChart.tsx`/`ComparisonChartInner.tsx`, `FutureEngineScreen.tsx`, `useChillGuardStore.ts` (scenario parameters)
  - Tests: `src/lib/__tests__/futureEngine.test.ts` (3 new tests; total 9 passing Vitest tests)
- **Verified Checks:** `npm test` (`9/9` passed), `npm run lint` (`0` errors), `npm run build` (`clean`), and browser check confirmed side-by-side Scenarios A–E, Scenario E safety-inspection gate, Scenario C `<8°C` chill-injury block, Early Intervention Window, deterministic Time Machine counterfactuals, and `0` console/hydration errors.

## Phase 2 — Live Data, Simulator, Twin (Completed & Verified)
- **Decisions Made:**
  - Switched Leaflet basemap tiles from `basemaps.cartocdn.com` (which currently returns `"API KEY REQUIRED"` watermark tiles to unauthenticated requests) to OpenStreetMap `tile.openstreetmap.org` styled with a dark-mode CSS filter (`.cg-dark-map`) and OpenStreetMap attribution so real India roads render crisply without needing a CARTO key.
  - Hero demo `CG-2026-0001` starts at `initialQuality: 71` (post-harvest tomato entering transit in `Good` grade) so triggering Refrigeration Failure + 120-min Delay cleanly pushes cargo toward ambient (`29.1°C`), slashes remaining shelf life (`331h 40m -> 84h 59m`), and flips risk from `Good -> Watch`.
- **Files Added:**
  - Pure `src/lib/`: `fetchWithFallback.ts`, `prng.ts`, `shelfLife.ts`, `validation.ts`, `weather.ts`, `sensorSource.ts`, `simulator.ts`, `twin.ts`
  - API routes: `src/app/api/weather/route.ts`, `src/app/api/prices/route.ts`, `src/app/api/routing/route.ts`
  - Components: `NewShipmentDialog.tsx`, `FleetMap.tsx`/`FleetMapInner.tsx`, `TwinMap.tsx`/`TwinMapInner.tsx`, `TemperatureChart.tsx`/`Inner.tsx`, `QualityTrajectoryChart.tsx`/`Inner.tsx`, `Sparkline.tsx`
  - Tests: `src/lib/__tests__/shelfLife.test.ts` (6 passing Vitest tests)
- **Verified Checks:** `npm test` (`6 passed`), `npm run lint` (`0 errors`), `npm run build` (`clean`), browser verification across Command Centre, live OSRM routing (`LIVE API`), fallback weather/prices (`FALLBACK`), `Good -> Watch` escalation on Refrigeration Failure + 120m Delay, and New Shipment creation (`CG-2026-0004`) with `0` console errors.
