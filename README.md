# ChillGuard

**See the future of every food shipment before it happens.** *(Predict • Simulate • Optimise • Preserve)*

ChillGuard is a software-only cold-chain and food-loss decision platform for farmers, transporters, warehouse operators, and distributors. It creates a living **digital twin** of perishable shipments, forecasts shelf-life loss with Monte Carlo uncertainty, tests alternative decisions in its **Food Future Engine**, evaluates deterministic multi-agent trade-offs, and logs human-approved actions.

> **Important Integrity Notice:**
> - **No physical sensors:** Temperature, humidity, door state, refrigeration faults, and vehicle GPS come from ChillGuard's built-in **Virtual IoT Engine** (`SIMULATED`).
> - **No food-safety certification & no automatic transactions:** All outputs are **model estimates** and **simulated outcomes**. Every action (reroute, cold storage, early sale, food rescue) requires explicit human checks and approval.

---

## 1. Installing Node.js (If Not Installed Yet)

1. Go to [https://nodejs.org](https://nodejs.org) in your browser and download the **LTS** (Long-Term Support) installer for Windows.
2. Run the downloaded installer and click **Next** through the default options until it finishes.
3. Open **PowerShell** (or **Command Prompt**) and verify it worked by typing:
   ```powershell
   node -v
   npm -v
   ```
   You should see version numbers printed (for example `v22.x.x` or `v24+` and `10.x.x`).

---

## 2. Optional Live API Keys (Runs Without Keys Too)

ChillGuard works cleanly even with empty keys (all missing live feeds automatically show **`FALLBACK`** badges and never crash). To enable live weather forecasts and Indian mandi prices:

1. Open `D:\innovexnitte\chillguard\.env.local` in Notepad or any editor.
2. On **line 1**, paste your OpenWeatherMap API key right after `OPENWEATHER_API_KEY=` (no spaces or quotes).
3. On **line 2**, paste your `data.gov.in` Agmarknet API key right after `DATA_GOV_IN_API_KEY=` (no spaces or quotes).
4. Save the file and restart the app.

*(Do not share or commit `.env.local` — it is ignored by `.gitignore`.)*

---

## 3. Running ChillGuard Locally

1. Open **PowerShell** and move into the project folder:
   ```powershell
   cd D:\innovexnitte\chillguard
   ```
2. Install packages (only needed the first time):
   ```powershell
   npm install
   ```
3. *(Optional)* Run the automated formula & constraint tests:
   ```powershell
   npm test
   ```
4. Start the development server:
   ```powershell
   npm run dev
   ```
5. Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 4. Three-Minute Demo Script — *"Operation Save the Shipment"*

*(You can also click **Demo Guide (6 Steps)** in the bottom-left sidebar inside the app for interactive **Go** buttons.)*

1. **Command Centre:** Start on the fleet dashboard (`CG-2026-0001`, `CG-2026-0002`, `CG-2026-0003`). Point out the top simulated-environment banner, live OSRM route (`LIVE API`), fallback weather/prices (`FALLBACK`), and simulated GPS (`SIMULATED`).
2. **Select Hero Tomato Shipment:** Click **Inspect Twin →** on **CG-2026-0001** (2,000 kg Tomato, Kolar → Chennai Koyambedu Market). Note it begins healthy (`Good`, ~12.0°C, ~331h remaining shelf life).
3. **Trigger Fault + Delay:** Under **Virtual IoT Event & Fault Controls**, click **Trigger Refrigeration Failure**, then click **Trigger 120-min Delay**. Click **Play** (or **Step +30 Sim Min** 4 times).
4. **Watch Risk Rise & Read Uncertainty:** Watch cargo temperature climb toward ambient (~29°C), remaining shelf life drop sharply (~85h), risk change from **Good** to **Watch**, and the **P10–P90** uncertainty band widen. Read **"Why Did Risk Change?"**.
5. **Run the Food Future Engine:** Open **Future Engine** in the sidebar. Compare Scenarios **A–E** side by side (`Reroute`, `Cold-Storage Transfer`, `Early Partial Sale`, `Food Rescue`), view the **Early Intervention Window** (`"Act within ... min"`), drag **Cold-Store Setpoint** below `8°C` to see chill-injury blocking, and scroll down to test a **Time Machine** counterfactual branch.
6. **Review Agents, Approve & Check Impact:** Open **Decision Centre**, toggle **Round 1 / Round 2** agent negotiation to show visible objections, adjust weight sliders live, click **Approve #1**, check all mandatory human verification boxes, and save the audit entry. Open **Social Impact** to review **Measured (`None yet`)** vs **Simulated Potential**, check safety inspection to allocate food across `SAMPLE — unverified` partners with Jain's fairness index, and click **Download JSON** or **Print Report**.

---

## 5. Known Limitations

- **Virtual IoT Only:** Temperature, humidity, door-open events, and truck GPS are deterministically simulated; real hardware probes are future work (`Data & Audit → How Real Sensors Plug In`).
- **Illustrative Commodity & Economic Parameters:** All shelf-life (`Tref`, `SLref`, `Q10`, chill injury) and economic numbers in `src/config/` are labelled **`ASSUMED`** and must be verified against ICAR/FAO post-harvest references before field use.
- **Sample Rescue Directory:** Nearby kitchens, food banks, and NGOs are deterministically generated around the vehicle and labelled **`SAMPLE — unverified`**.
- **Public Map & Routing Endpoints:** Routing uses the public OSRM demo server (cached 24h, falling back to `1.3×` straight-line distance at 45 km/h). Map basemaps use OpenStreetMap tiles styled into dark mode via CSS because CARTO's unauthenticated public tile endpoint now returns an API-key watermark.
- **Local Browser Persistence:** Decisions and shipment changes persist in browser `localStorage` (no backend database).
