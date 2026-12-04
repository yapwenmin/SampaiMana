# SampaiMana

*Banjir sampai mana?* SampaiMana tells flood-prone households how deep the water will likely get **at their own house**, and roughly when. It works from river gauge data, past floods at the same spots, and one-tap reports from neighbours upstream.

Entry for the ATOX Hackathon, Climate Resilience track. The full plan is in the PRD.

> **Everything in this repo currently runs on SAMPLE DATA.** The place, gauge, streets, flood nights and depths are all synthetic. The app shows a banner saying so. Do not quote any number from it in the pitch: re-run on the pilot area's real floods first (see [model/data/README.md](model/data/README.md)).

## What is built

| PRD feature | Status | Where |
|---|---|---|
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
| Not built yet | Live JPS reading, AI photo check, camera water line, FABDEM bathtub map, family watch as a second house, other languages, Capacitor Android build, 3D house view | |

## How it works

1. **Simple rule (baseline):** for each street, "what depth came within 12 hours when the gauge was at this level before".
2. **Range model:** gradient boosting with quantile loss gives low / middle / high estimates of peak depth and arrival time. It starts from the simple rule's answer for that street and corrects it using how fast the river is rising, the upstream gauge, rain over 24 hours, and distance to the river. The band is widened by a margin learned on floods the model never saw, so it covers about 80% of real depths.
3. **House adjustment:** street depth minus floor height (steps × 17 cm).
4. **Neighbour update:** an upstream report that differs from what the model expected there scales the forecasts for streets below. The effect is weighted by distance and by how many reports agree, and the weights are learned in the backtest. A single report counts for little. "Above head" can only push forecasts up.
5. **Confidence:** set by band width, and always low when the river is above any past level.
6. **Rules, not AI:** alert levels and every action message are fixed templates. "Leave now" means waist-deep or worse inside the house, due within 6 hours. The official warning level is always shown next to the estimate.

## Run it

**Model** (Python 3.11 to 3.13):

```sh
cd model
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
.venv\Scripts\python backtest.py     # leave-one-flood-out test -> results/backtest.md (~2-3 min)
.venv\Scripts\python export.py       # writes app/public/data/replay.json for the app
.venv\Scripts\python -m unittest discover -s tests
```

**App:**

```sh
cd app
npm install
npm run dev        # http://localhost:5173 (one link: phones get the resident layout)
npm test
npm run build
```

## Booth set-up

- **Offline (no setup):** reports sync between tabs of the same browser. Open the app in one tab and use the Report tab in another, or narrow a window to see the phone layout.
- **Judges' own phones:** create a Supabase project, run `supabase/schema.sql`, put the URL and anon key in `app/.env.local` (see `app/.env.example`), and deploy to Vercel. Make a QR code of the app link (live: https://sampaimana.vercel.app). The same link shows the full dashboard on a big screen and the resident layout (my house, big report buttons, map) on a phone. Old `?role=lapor` links still open the phone layout.
- **Telegram alert to a second judge:** create a bot with @BotFather and add it to a demo group. Set `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` in Vercel and `VITE_TELEGRAM_ENABLED=1`. The dashboard then sends the Malay alert to that group whenever the house's alert level goes up.
- The map tiles need internet. If the booth wifi fails, the forecast, replay and alerts still work, but the map background is blank.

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
supabase/         reports table for multi-phone demos
```
