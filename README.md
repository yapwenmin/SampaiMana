# SampaiMana

*Banjir sampai mana?* SampaiMana tells flood-prone households how deep the water will likely get **at their own house**, and roughly when. It works from river gauge data, past floods at the same spots, and one-tap reports from neighbours upstream.

Entry for the ATOX Hackathon, Climate Resilience track. The full plan is in the PRD.

> **Everything in this repo currently runs on SAMPLE DATA.** The place, gauge, streets, flood nights and depths are all synthetic. The app shows a banner saying so. Do not quote any number from it in the pitch: re-run on the pilot area's real floods first (see [model/data/README.md](model/data/README.md)).

## What is built

| PRD feature | Status | Where |
|---|---|---|
| Landing page (sample-data notice, how it works, carousel, EN/BM) | Done | `app/src/components/Landing.jsx`, `app/src/components/Carousel.jsx` |
| House set-up (pin, steps, last flood height) | Done | `app/src/components/HouseSetup.jsx` |
| Depth and time forecast as a range with confidence | Done | `model/sampaimana/model.py`, `app/src/components/ForecastCard.jsx` |
| One-tap neighbour report | Done (no photo yet) | `app/src/components/ReportPanel.jsx` (big buttons on phones) |
| Downstream update from reports | Done | `model/sampaimana/neighbour.py` ↔ `app/src/lib/forecast.js` |
| Malay alert with 3 actions (fixed templates) | Done, in-app + Telegram | `app/src/lib/text.js`, `app/api/alert.js` |
| Flood map | Done (points per street, no FABDEM layer yet) | `app/src/components/FloodMap.jsx` |
| Flood replay (booth) | Done | replay bar in `app/src/App.jsx` |
| JKKK view | Done | `app/src/components/StreetList.jsx` |
| Relief centre pointer | Done (in "leave now" actions) | `app/src/lib/text.js` |
| Proof panel (backtest vs simple rule) | Done | `app/src/components/ProofPanel.jsx` |
| 3D house view with forecast water (Hi3D photo → 3D) | Done | `app/src/components/House3D.jsx`, `app/src/lib/scene3d.js`, `app/api/hi3d.js` |

### Not built yet

- Live JPS water-level reading
- AI photo check
- Camera water line
- FABDEM bathtub flood map
- Family watch as a second house
- Other languages
- Capacitor Android build

## Architecture

```mermaid
flowchart TB
    subgraph Offline["Offline data pipeline (model/)"]
        A[Sample or pilot data] --> B[Range model +<br/>neighbour update]
        B --> C[export.py]
    end

    C --> D[(replay.json)]

    subgraph Web["Web app (app/)"]
        E[Root.jsx] -->|first visit| F[Landing page]
        E -->|?app=1 or ?role=lapor| G[Dashboard]
        F -->|Open dashboard| G
        D --> G
        G --> H[Components]
        H --> I[lib: forecast, text]
        G --> J[lib: store]
        G --> K[lib: alert]
    end

    J -->|reports| L[(Supabase)]
    J -.->|offline| M[Same-browser sync]
    K --> N[api/alert.js]
    N --> O[Telegram group]
    H -.->|map tiles| P[OpenStreetMap]
```

**Reading the diagram:**

- The model runs offline. Its output is exported to `replay.json`, which the app loads.
- The landing page appears first. Every route into the dashboard goes through `App.jsx`.
- Reports go to Supabase when it is configured. Otherwise they sync between tabs of the same browser.
- Telegram alerts go through a serverless function, so the bot token stays out of the browser.
- The map needs internet for its tiles. Everything else works offline after the first load.

## How it works

1. **Simple rule (baseline):** for each street, "what depth came within 12 hours when the gauge was at this level before".
2. **Range model:** gradient boosting with quantile loss gives low / middle / high estimates of peak depth and arrival time. It starts from the simple rule's answer for that street and corrects it using how fast the river is rising, the upstream gauge, rain over 24 hours, and distance to the river. The band is widened by a margin learned on floods the model never saw, so it covers about 80% of real depths.
3. **House adjustment:** street depth minus floor height (steps × 17 cm).
4. **Neighbour update:** an upstream report that differs from what the model expected there scales the forecasts for streets below. The effect is weighted by distance and by how many reports agree, and the weights are learned in the backtest. A single report counts for little. "Above head" can only push forecasts up.
5. **Confidence:** set by band width, and always low when the river is above any past level.
6. **Rules, not AI:** alert levels and every action message are fixed templates. "Leave now" means waist-deep or worse inside the house, due within 6 hours. The official warning level is always shown next to the estimate.

## Run it

### Model (Python 3.11 to 3.13)

**Windows (PowerShell or Command Prompt):**

```sh
cd model
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python backtest.py     # leave-one-flood-out test -> results/backtest.md (~2-3 min)
.venv\Scripts\python export.py       # writes app/public/data/replay.json for the app
.venv\Scripts\python -m unittest discover -s tests
```

**macOS and Linux:**

```sh
cd model
python3.13 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python backtest.py     # leave-one-flood-out test -> results/backtest.md (~2-3 min)
.venv/bin/python export.py       # writes app/public/data/replay.json for the app
.venv/bin/python -m unittest discover -s tests
```

### App

Run these from `app/` on any operating system:

```sh
cd app
npm install
npm run dev        # http://localhost:5173
npm test
npm run build
```

`npm run dev` already listens on your local network, so you can open the same address on a phone on the same wifi. Phones get the resident layout (my house, big report buttons, map). Big screens get the full booth dashboard.

### Links that control the layout

- `/` shows the landing page first. Tap **Open the dashboard** to continue.
- `/?app=1` skips the landing page and opens the dashboard.
- `/?role=lapor` skips the landing page and opens the phone layout. Old QR codes use this link.

## 3D house view (Hi3D)

Open **My house in 3D** above the map (or `/?app=1&view=3d`). The water sits at the forecast's middle estimate for the house's street. It follows the replay, so pressing ▶ shows the flood rising up the house. The orange sleeve on the post is the low–high range. The tick marks are the same body heights as the forecast bands, measured from the house floor (steps × 17 cm).

- **Sample house:** built in code to real sizes, with the steps from house set-up, a car and a 1.6 m person for scale. Needs no key, and works offline.
- **Photo of my house → Hi3D:** the photo is shrunk to 1280 px and sent to `/api/hi3d`, which calls Hi3D v3.0 directly on your Hi3D account (2048quality, texture, no PBR, GLB: about 40 credits). fal.ai's hosted Hi3D is a backup if only `FAL_KEY` is set. The job is saved in the browser, so a reload resumes it instead of paying again. Hi3D's download links last one hour, so the app asks Hi3D for a fresh link each time it loads a saved model.
- **Set size from the door:** a Hi3D model has no real-world scale. Tap the bottom, then the top, of the front door. The model is scaled so the door is 2.1 m and its bottom sits on the floor level. Until then, the house is assumed to be 5 m tall.
- **Try another level:** a slider for the pitch ("what does waist-deep look like?").

Set-up:

1. In the Hi3D API Console, create an API key. You get an Access Key and a Secret Key (shown once).
2. Put `HI3D_ACCESS_KEY=...` and `HI3D_SECRET_KEY=...` in `app/.env.local` for `npm run dev`, and in Vercel's environment for the live app. Set `HI3D_PASSCODE` too before sharing the link, so strangers can't spend your credits.
3. **Offline booth demo:** generate your best house once, tap **Save .glb**, and put the file at `app/public/models/demo-house.glb`. A **Saved Hi3D house** button then appears, and needs no internet or key.

## Booth set-up

### Offline (no setup)

- Reports sync between tabs of the same browser.
- Open the app in one tab and use the Report tab in another, or narrow a window to see the phone layout.
- The map tiles need internet. If the booth wifi fails, the forecast, replay and alerts still work, but the map background is blank.

### Live (judges' own phones)

1. Create a Supabase project and run `supabase/schema.sql`.
2. Copy `app/.env.example` to `app/.env.local` and put in the Supabase URL and anon key.
3. Deploy the `app` folder to Vercel.
4. Make a QR code of the app link. The live app is at https://sampaimana.vercel.app.

### Telegram alert to a second judge (optional)

1. Create a bot with @BotFather and add it to a demo group.
2. In Vercel, set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`.
3. Set `VITE_TELEGRAM_ENABLED=1` in your environment.

The dashboard then sends the Malay alert to that group whenever the house's alert level goes up.

## Current backtest (sample data, not for the pitch)

See [model/results/backtest.md](model/results/backtest.md). On the synthetic floods, the model beats the simple rule on every hidden flood, and neighbour reports help a little. Both results partly follow from how the sample data was generated: it includes local effects that only neighbours can see. **Only real floods can show whether either holds.** The record 2014-style flood is predicted poorly, as the PRD expects.

## Repo layout

```
model/            Python: sample data, range model, neighbour update, backtest, export
  sampaimana/     library code
  data/README.md  the data format real pilot data needs
  results/        backtest output
app/              React + Vite + Leaflet app (deploy the app folder to Vercel)
  api/alert.js    Telegram alert function
  public/data/    replay.json written by model/export.py
  public/landing/ landing page screenshots (carousel)
  src/main.jsx    loads styles in order: styles.css, dashboard-premium.css,
                  components-polish.css, views-polish.css
  src/Root.jsx    chooses landing page or dashboard
  src/components/Landing.jsx   landing page
  src/components/Carousel.jsx  screenshot carousel (motion)
  src/landing.css              landing page styles
  src/landing-carousel.css     carousel styles
  src/dashboard-premium.css    dashboard shell styles
  src/components-polish.css    form, report and forecast styles
  src/views-polish.css         map, pin, legend and table styles
supabase/         reports table for multi-phone demos
```
