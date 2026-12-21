# TrafficSense AI

[Open the live GitHub Pages demo](https://shanmukha-belide-pixel.github.io/TrafficSense-AI/)

TrafficSense AI models 12 junctions, 17 connecting roads and nine software agents. Choose a city on Home to watch a simulated 3D intersection. Pause or resume with the round control, or select the junction to open Live Simulation. The preview runs separately from your saved session and starts paused when reduced motion is enabled.

## AI Concepts Mapping

| FAI topic | What to demonstrate | Implementation |
| --- | --- | --- |
| Multi-agent systems | Observe traffic, request a signal phase and move vehicles through a junction. | [`City`](public/engine.js#L41), [`scan()`](public/engine.js#L116), [`tick()`](public/engine.js#L210) |
| Uninformed and informed search | Compare nine searches, including breadth-first, uniform-cost and A*, on the same road network. | [`search()`](public/ai.js#L16) |
| Goal-based planning | Trace an emergency route through preconditions, actions and effects. | [`plan()`](public/ai.js#L48) |
| Constraint satisfaction | Allocate green time within a cycle budget and enforce clearance before switching. | [`schedule()`](public/ai.js#L56), [`safety()`](public/engine.js#L26) |
| Knowledge representation and reasoning | Follow forward chaining and a cycle-safe backward proof from an observed emergency to priority. | [`infer()`](public/ai.js#L75) |
| Probabilistic reasoning | Fit a naïve Bayes model on synthetic samples and estimate a congestion class. | [`fitBayes()`](public/ai.js#L95), [`predict()`](public/ai.js#L102) |
| Supervised learning | Fit a CART decision tree to simulated phase requests and classify a new observation. | [`tree()`](public/ai.js#L113), [`classify()`](public/ai.js#L128) |
| Adversarial search | Compare minimax with and without alpha-beta pruning in the algorithm lab. | [`game()`](public/ai.js#L134) |
| Monte Carlo tree search | Follow node selection, simulated rollouts and value updates in the lab. | [`monte()`](public/ai.js#L148) |
| Reinforcement learning | Learn when to hold or switch a signal using local traffic measurements. | [`trainEpisode()`](public/engine.js#L282), [`update()`](public/ai.js#L130) |

**How the reward works.** Every four simulated seconds, each junction counts the vehicles it served during that interval. It earns credit for these crossings and reductions in its queue and longest wait. Its remaining queue, share of stopped vehicles, unsafe switch requests and excessive waits reduce the reward. The junctions share a Q-table. Each episode averages 240 updates across 12 junctions and 20 decisions.

**Data sources.** The GitHub Pages demo runs the simulation in your browser and stores sessions locally. The optional Cloudflare deployment adds shared results and server-backed data services. The vehicle movements are simulated, and the 2025 city traffic figures are historical. Do not connect this educational model to traffic infrastructure.

---

## 🏗️ Architecture

![TrafficSense AI architecture with browser simulation, a Cloudflare Worker backed by D1, and external map and traffic services](public/architecture.svg)

The browser simulates vehicles and traffic lights. The Worker stores shared trial results in D1 and retrieves weather observations, street geometry and satellite imagery. Live traffic reports appear separately from simulated vehicle movements.

---

## Present a traffic experiment

Choose Compare signals on Home and select Present. Play demo replays a four-minute comparison in 30 seconds at 8× speed. Pause, seek, or show the final result. New trial changes the random seed for both runs. Export CSV saves the per-second readings for both controllers, including vehicles waiting to enter the network.

The two runs use the same 60-second warm-up, the same sequence of entry attempts and the same model of movement and clearance. The fixed plan requests 16 seconds per green. The coordinated plan reassigns 32 seconds of green every 42 seconds based on recent arrivals. It staggers the signals along the two grid axes using estimated road travel times. Actual timings depend on minimum green, clearance and fairness rules. The signal views show one modelled junction, while the chart and counts describe the entire 12-junction network.

Office rush increases east–west demand for 150 seconds and then returns to the city's daily rates. Heavy rain slows vehicles and raises arrival demand. The chart shows cumulative stopped seconds since the end of warm-up divided by all vehicles initially present or arriving since. Delays outside the network count, even when a road is full. These are simulated results for the selected trial and cannot predict performance on real streets.

## Deploy the complete app from GitHub

1. In [Cloudflare Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/), connect [the GitHub repository](https://github.com/shanmukha-belide-pixel/TrafficSense-AI). Choose the repository root and production branch `main`. Use the Worker name `trafficsense-ai` from `wrangler.jsonc`.
2. Use Node.js 24 with zip installed. Set the build command to `npm run verify` and deploy with `npx wrangler@4 deploy`. Only deploy trusted branches. Never commit API tokens.
3. The configuration requests [automatic D1 provisioning](https://developers.cloudflare.com/workers/wrangler/configuration/#automatic-provisioning) for the DB binding. The first database request creates the three tables if missing. After the first deployment, record the assigned database ID in the D1 entry in wrangler.jsonc to pin later deployments to the same database. If you already have a dedicated database, specify its ID before deploying.
4. Check that the published root opens the home screen and that `/api/city?city=hyderabad` returns a profile. Save a simulation run and check it after refreshing.

This setup publishes the app on workers.dev. The database begins empty. Visitors can submit simulation results and read recent results shared across browsers. Keep personal data out of submissions. Real traffic overlays still depend on provider coverage and any required user credentials. GitHub Pages alone serves only the static interface.

## Run locally

Use a modern browser and start the Python Fundamentals of AI (FAI) backend server (zero external dependencies required):

```sh
python -m backend.server
```

This serves `public/`, exposes all Fundamentals of AI endpoints (`POST /api/ai/search`, `plan`, `advise`, `schedule`, `infer`, `knowledge`, `predict`, `tree`, `minimax`, `mcts`, `qlearn`, `GET /api/health`, `GET /api/ai/concepts`), and persists city runs in local SQLite (`backend/traffic.db`). When hosted statically (e.g. GitHub Pages), the frontend automatically falls back to browser-side execution unless `?python=<backend-url>` is provided. For ASGI deployment with Uvicorn (`requirements.txt`), run `uvicorn backend.server:app`.

Open http://localhost:8080 in a browser. Direct file URLs can block JavaScript modules. To update the source archive after editing the application, run the following commands from the project directory.

```sh
npm run build
```

The build creates a standalone source download in `public/TrafficSense-AI.zip` and a separate Worker module in `dist/server/index.js`. The Worker excludes ZIP files.

## Real data

Live traffic opens the Waze Live Map at city-centre zoom without credentials. Full city, Full state and the recenter button fit the entire region. Choose a neighbourhood or city in the dropdown or use a location shortcut to zoom in. Google Maps traffic opens the selected area separately. Panning inside Waze does not change that selection. The embedded map uses https://developers.google.com/waze/iframe/. Missing reports do not imply clear roads.

Connect TomTom activates traffic within this tab. The road reading is for a single road near the centre marker. Moving the map checks a new location after a short pause. Current and free-flow speeds are in km/h. The IST timestamp records the request check time. Road colours show speed relative to free flow on covered roads. Uncoloured roads have no displayed traffic information. An access error, missing segment or quota limit is reported explicitly. Refresh traffic retries the request. Disconnect or reload to clear the key.

Choose Full city or Full state to frame the metro or state. The app fits approximate geographic extents to the viewport without zooming to an example route. These bounds are for display only. The map supports panning outside the selected area. In Streets or Satellite, use the zoom controls, pinch or Ctrl-scroll. Use the target button to restore the full view.

Satellite opens on the 2025 Sentinel-2 cloud-reduced mosaic, with native imagery through zoom 14. EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH contains modified Copernicus Sentinel data 2025, via https://maps.eox.at under CC BY-NC-SA 4.0 for non-commercial use. This private educational site displays the layer with attribution.

For a specific UTC date, choose Suomi NPP VIIRS or Terra MODIS. These daily images come from NASA Global Imagery Browse Services (GIBS), operated by NASA/GSFC ESDIS with NASA/HQ funding. The initial NASA date is yesterday UTC. Zoom above level 9 enlarges NASA pixels. No individual cars or live traffic are identified from imagery. Explore the source at https://worldview.earthdata.nasa.gov/.

Failed image requests retry through the site's restricted imagery endpoint. The map rejects empty black NASA tiles. If a source fails, the whole map changes to the labelled alternative to avoid mixing dates, then to street geography if neither service responds. Retry checks the original selection. Google Maps satellite follows the map centre and zoom.

The worker checks NOAA Aviation Weather Center METAR reports at https://aviationweather.gov/data/api/ for the chosen city's airports. When the JSON feed fails or has no current reports, the worker checks individual station files at https://tgftp.nws.noaa.gov/data/observations/metar/stations/. Only reports less than 90 minutes old are shown. The timestamp is converted to Indian Standard Time. These readings and the annual city figures below the map are local to the selected city, including when viewing its surrounding state.

## City maps and hosted data

Select any of the six cities in the header. The sun or moon switches themes. OpenStreetMap serves the street tiles and the labelled neighbourhood pins use approximate centre coordinates. Street tiles require an internet connection. The optional Connect TomTom feature sends a user-provided TomTom key directly to TomTom for traffic tiles and driving routes. It needs both Traffic and Routing API access to enable both features. It remains in tab memory. Reopening the site requires reconnecting the layer. Live-speed tiles refresh every five minutes while the city map is visible.

The historical figures use the 2025 city-area views (not metro) linked from each chart at https://www.tomtom.com/traffic-index/ for Hyderabad, Bengaluru, Mumbai, Chennai, Kolkata and New Delhi. Morning and evening delays are relative to free flow. The two charts show annual, morning rush and evening rush figures for a 10 km drive and congestion. In the separate lab, weather estimates come from https://open-meteo.com/ at the city map centre. They are model data, not direct sensor measurements. The page checks for fresh estimates while open. No weather value is assumed when offline.

Simulate these conditions chooses the dry profile for zero precipitation, a light rain scenario below 1 mm per 15 minutes and a heavy rain scenario at or above that threshold. These thresholds are modelling choices. Heavy rain reduces simulated speed from 12 to 7 m/s and raises arrival demand by 28%. City traffic is scaled using historical extra travel time, not real vehicle counts. The three-way trial measures average accrued wait across all admitted vehicles. The end-of-run stopped share is a snapshot. No weather effect is presented as measured road data.

For deployment, run node build.mjs with Node.js 24 and zip installed. The deployable ES module is dist/server/index.js. It serves embedded assets and the city, weather and runs APIs. For this standalone module, bind a Cloudflare D1 database as DB and apply drizzle/0000_city_data.sql once before the first request. The GitHub deployment uses cloudflare.mjs and serves public files separately. The API keeps city profiles, weather records from the last 30 days and the latest 100 simulation results per city. City comparisons are saved in the shared site database. The simple local static server uses bundled profiles, direct weather requests and browser-local trial history. Simulation session snapshots, preferences and learning remain device-local.

## Road and detour monitoring

In Directions, select two neighbourhoods or switch to Full state and choose two cities. The cyan line shows the selected route. With no TomTom Routing key, OSRM supplies road geometry and distance. Travel times and congestion are withheld. The Google Maps directions link opens the chosen endpoints for a provider-side trip check.

With a valid TomTom Routing key, the site compares current journey estimates with free-flow times. It recommends a faster route when delay reaches 25% and an alternative saves at least 30 seconds. The page checks again every five minutes. An unavailable feed does not fall back to simulated demand. Returned routes depend on provider coverage.

## Simulation lab

Use Home and select Simulation dashboard to access the lab. The command centre and simulation use separate inputs. The lab has simulated vehicles, demand, schedules and predictions. These values do not power the live map.

Live Simulation opens in the 3D junction view. Choose one of the 12 simulated junctions from the dropdown or click a sensor node. Each city has 12 named neighbourhoods. The 3D junction and Street view selectors stay in sync. The illustrated scenery varies by location and nearby crossing. The buildings, waterfronts, trees and parks are artistic interpretations. Street view uses mapped approaches when available. Car IDs, signal phases and dashboard values follow the simulation. Arrows show phase permissions. Lateral placement spreads single-queue model traffic across visual lanes for readability. The 3D view does not reproduce surveyed geometry or a camera feed.

The IoT overlay represents virtual sensors. Camera markers count queued vehicles, LiDAR markers report the percentage of the last 60 metres of each approach occupied by vehicles averaged over four approaches, and loop detector markers count crossings over the last simulated minute. The ID labels on vehicles identify simulated vehicles during this run. The displayed vehicle rates count simulated crossings in the past simulation minute.

The charts below the 3D scene and the default Analytics & Reports view use the TomTom Traffic Index 2025 city figures linked above. Connect TomTom with your own key from https://my.tomtom.com/keys for current and free-flow speed and travel time on a covered road segment near the selected area. Times are shown only when provided. The key stays in tab memory. Live charts use the Traffic Flow Segment Data endpoint and refresh approximately every five minutes while visible. The IST timestamp indicates the time of the check. Traffic charts do not measure the animated intersection, car counts or signal phases. Simulation report opens the separate lab analysis, including its export controls.

Street view (#live-simulation?view=street) shows a single full-width 3D scene. Choose an area to look up nearby four-way intersections. The renderer uses OpenStreetMap approaches when available, estimated OSRM bearings otherwise, and standard road angles while waiting or offline. Buildings, lanes, vehicles and signals are simulated. The Command Center retains the separate geographic street map.

The separate junction planner checks the active path every four simulated seconds. It uses A* to avoid roads with 60% or higher model load and closed roads. It reports when a bypass is slower or unavailable. The displayed travel costs use simulated conditions. This educational app does not provide turn-by-turn navigation.

Street geometry uses © OpenStreetMap contributors under ODbL via https://overpass-api.de/ and https://router.project-osrm.org/. Refer to https://www.openstreetmap.org/copyright for licence information. Open map services are best effort. The hosted worker requests predefined areas and can cache geometry for one day. The browser retries directly if the hosted request fails.

## Verify

Use Node.js 24 or later and the `zip` command. The project has no npm dependencies. To run the UI checks, tests, build and Worker syntax check together, run the following command.

```sh
npm run verify
```

The suites include map projection, route monitoring, street geometry extraction, simulated delays, selection of a detour and weather persistence. The first suite covers signal clearance and spacing, ten scenarios, emergency priority and replanning, search correctness, constraints, inference, Bayesian normalization, tree learning, game search, seeded comparisons and Q-table updates. The second uses lightweight DOM and drawing stubs to check template output, selected controls, each lab mode and storage serialization. It does not assess browser rendering, real input events or responsive layouts.

## Try the simulator

- The simulation dashboard starts after 300 seconds of seeded simulation. The clock in the header is local wall time. Event timestamps are elapsed simulation time. Use the scenario menu to start a new run after a 90-second warm-up. Reset uses the same warm-up with the current settings.
- In Live Simulation, change directional per-lane demand, speed or weather, open and close links, dispatch an ambulance from the selected simulated junction or request a phase. Zoom and drag the map for a closer view. Scenario saves capture configuration and network conditions. They replay from the seed. The current session snapshot preserves vehicle positions and the random generator state.
- AI Agents shows observations and actions. Detection and safe signal scheduling are always on. Disabling optional agents stops their scheduled work. Direct lab experiments are independent.
- In Route Optimization, select two junctions and an algorithm. Change a road weight or choose an obstacle, then run the search. Compare all methods on the same snapshot. A* and uniform cost minimize the current positive travel cost. Greedy, hill-climbing and beam searches can miss better paths. A limited search may fail even on a connected network.
- Emergency Control uses A* to plan a corridor. The vehicle requests priority as it reaches each detection zone. If a link closes, the planner can reroute. Time estimates exclude signal delays. A blocked network can prevent arrival.
- Reinforcement Learning trains in separate short simulation episodes. Select Use policy to apply learned values to live signals. Unseen states use adaptive scheduling. Decision trees learn to mimic observed phase requests.
- Analytics runs three fresh 240-second simulations with identical demand draws and network weights. Improvement is relative to fixed-time mean accrued wait across all admitted vehicles, including vehicles still traveling. When no trained values are available, the Q-learning trial falls back to adaptive control. Exports include session measurements and the most recent benchmark.
- Settings changes persist on this device. Reset application data clears the local TrafficSense records.

## Implementation

The HTML entry point loads ES modules. app.js coordinates views, controls, storage, training and exports. ui.js provides reusable components and interactive chart rendering. map.js draws a fictional street network, traffic, junction lights and search traces. engine.js owns lanes, observations, safety transitions, vehicle movement, agents and trials. ai.js contains search, planning, inference, constraint optimization, Bayesian tables, CART and Q updates. lab.js provides standalone step-by-step experiments.

Each simulated second contains four motion updates. A car has a length, an approach direction, an accumulated wait and a consecutive stopped time. Movement respects the preceding vehicle and the available exit space. A single axis can receive green. Phase reversal requires a minimum green, three seconds of yellow and at least two seconds of all red. Occupied intersections delay release. Fairness limits apply to signal requests and cannot guarantee an individual travel time. Traffic primarily travels straight through the grid. Emergency routes allow turns and a blocked emergency approach can divert vehicles ahead of the responder. Pedestrian crossings are drawn as markings only.

Vehicle counts originate from occupied lanes. Congestion is the share of stationary vehicles. Road color combines occupancy, queue size and added congestion. Travel cost uses road length, speed, congestion and weather. The A* heuristic multiplies minimum edge travel cost by Manhattan distance in grid hops. Bayesian class and conditional probability estimates use 1,500 synthetic samples with smoothing. Peak periods represent time of day. Forecast accuracy compares a prediction with the class observed 30 simulation seconds later.

The active snapshot is written every eight seconds and on page exit. Data remains in browser local storage. History is bounded to 720 traffic samples, 150 recent communication events, 100 route executions, 180 evaluated forecasts and eight prior session summaries. Clear storage or change browser profiles to start over. CSV and JSON downloads can preserve results separately. There is no municipal signal integration.

Inter and Lucide licenses are included in public.
