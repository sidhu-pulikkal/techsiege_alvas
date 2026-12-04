# ChillGuard

**See the future of every food shipment before it happens.** *(Predict • Simulate • Optimise • Preserve)*

ChillGuard is a software-only cold-chain and food-loss decision platform for farmers, transporters, warehouse operators, and distributors. It builds a living digital twin of perishable shipments using simulated IoT sensors and GPS combined with live weather, mandi market prices, and road routing.

> **Important Scope Notice:** ChillGuard does **not** use physical IoT sensors (sensor and GPS readings come from the built-in Virtual IoT Simulator), does **not** certify food safety, and does **not** execute transactions automatically. Every recommendation requires human review and approval.

---

## 1. Adding Optional Live API Keys

ChillGuard works right out of the box in **FALLBACK** mode even with empty API keys. To enable live weather forecasts and Agmarknet mandi market prices:

1. Open `D:\innovexnitte\chillguard\.env.local` in any text editor (Notepad or VS Code).
2. Paste your OpenWeatherMap key on line 1 right after `OPENWEATHER_API_KEY=` (no spaces or quotes).
3. Paste your data.gov.in Agmarknet key on line 2 right after `DATA_GOV_IN_API_KEY=` (no spaces or quotes).
4. Save the file and restart `npm run dev`.

---

## 2. Running Locally

1. Open a terminal in `D:\innovexnitte\chillguard`.
2. Install packages (only needed once):
   ```powershell
   npm install
   ```
3. Start the app:
   ```powershell
   npm run dev
   ```
4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 3. Build Status

- **Phase 1 — Foundation:** Project initialized, Midnight UI shell, 6-screen navigation, shared domain types, commodity & economic assumptions, and seeded demo shipments configured.
- *(Phases 2–6 will be completed step by step.)*
