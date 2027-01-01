# Mission Control

Mission Control plans refueling missions for jump freighter pilots who fuel alliance
infrastructure. It reads the open citadel fuel tasks from Central Command, groups them, and shows missions with steps and a cargo list.

The site is static. It keeps the settings and the last Central Command read in the browser (`localStorage`). No data goes to a server.

The root page (`/`) shows the home page until the extension is installed, and then the active mission,
with the Dispatch and Settings panels. It finds the extension with an operation that the extension refuses
(`src/ui/presence.js`), so the check reads no Central Command data. `?demo` always opens the app, and the home
page stays at `/welcome/`.

## Look

The pages look like plain HTML of 1999: the default font and colors of the browser, tables with
borders, and horizontal rules. There is no stylesheet for the look. `src/ui/motion.css` holds only
movement: the transitions between screens (`src/ui/transition.js`, the View Transitions API) and
small animations. The drawings (the map, the route marks) take their colors from `src/ui/ink.js`.

Settings has a list of color schemes. Each scheme has a light and a dark palette, and the pilot can
select auto (the system setting), light or dark. `src/ui/schemes.js` holds the palettes, and
`src/ui/ink.js` sets the color attributes of `<body>`. The default scheme sets none, so the browser
gives the colors. The privacy page has no scripts and keeps the colors of the browser.

The claim panel belongs to the extension and has the colors of Central Command, because it gives
the site access to Central Command. It slides in from the top middle, like the panels of the site
from their sides. The content script `extension/panel.js` puts it in the page as a frame of the
extension in a closed shadow root, so the page cannot read it or press Claim. Claim is on only
while Chrome says that the button is fully visible (IntersectionObserver v2), so the page cannot
hide the panel and get a click through it. When the panel goes away, the claim is cancelled. A tab
that has no content script (it was open before the extension came) gets the panel in a window of
its own.

A narrow window gets one column from `src/ui/useNarrow.js`, not from CSS.

## Parts

| Folder            | Contents                                                                                  |
| ----------------- | ----------------------------------------------------------------------------------------- |
| `extension/`      | Chrome extension (Manifest V3). It reads Central Command with your Central Command login. |
| `extension/fp.js` | The Ramda combinators that the extension is written in                                    |
| `src/rc2/`        | Client for the extension, and conversion of Central Command rows to tasks                 |
| `src/planner/`    | Pure planning functions: map, distances, gate search, the planner                         |
| `src/shuttle/`    | Pure planner of frack reset missions: one shuttle, its pilot and start, the gate route    |
| `src/ui/`         | The site (Vite and React). The planner runs in a Web Worker.                              |
| `src/demo/`       | An invented scenario for `?demo` and the tests. No Central Command data.                  |
| `data/`           | `map.json`: systems, positions and gates                                                  |
| `test/`           | `node:test` tests with invented fixtures only                                             |

All fuel amounts and volumes are in `src/config.js`.

## Run it

```bash
pnpm install
pnpm test
pnpm build:extension -- --dev
pnpm dev
```

1. Open `chrome://extensions`, set Developer mode to on, click "Load unpacked" and select
   `dist-extension/`. The development extension ID is `ncijhmjnndkpjfchakobbhklpbnjogbp` (the `key`
   in the manifest keeps it the same on each computer). On localhost the site uses this ID. The
   Chrome Web Store version has the ID `cklaifblfiabbfkmnpkpmoalaeilpbpo`, which mc2.edencom.link
   uses.
2. Log in to Central Command in the same Chrome profile.
3. Open the address that `pnpm dev` shows.

Open `/?demo` to see the site with invented data and no extension.

`pnpm plan:demo [tasks] [700000]` prints a plan for invented tasks in the terminal.

## Active Mission

`#/fly` shows the steps to fly the citadel fuel tasks that you hold: the load,
each jump and each hauler trip, one at a time, with a button to mark each
step done. Active Mission shows the tasks of the pilot that you select in its "Flying
as" list, and remembers that pilot for the next visit. It reads the exact
amounts from the notes of `/api/tasks/active`. The flight and its
marks stay in localStorage until you end it. If you claim more tasks during a
flight, Active Mission plans the steps that are not done again, from where you are.

## Mission kinds

The active mission is always the page. The Dispatch link (left of the header,
`#/dispatch`) opens a panel from the left, and the Settings link (right,
`#/settings`) opens a panel from the right, on top of it. The same link, Esc or a
click on the dim area closes the panel. In Dispatch, the drop-down
list in the legend of the mission list selects one of four kinds. Each
kind is a set of three accounts:

| Kind                                    | Fuel goes in                                                                                 | Jumps                                 | Stops                           | Cynos                 |
| --------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------- | --------------------- |
| 1 Jump Freighter (2 accounts for cynos) | 1 freighter hold, less the packed Torrent                                                    | the "Max LY" setting, docks only      | docks                           | cyno characters       |
| 2 Jump Freighters (1 account for cynos) | 2 freighter holds, less the packed Torrent                                                   | the setting, docks only               | docks                           | cyno characters       |
| Blops + Deluge (and a covert ops)       | one Deluge infrastructure hold: 30,000 m³ and 10% for each level of Upwell Hauler (Settings) | 8 LY, any low or null security system | any low or null security system | one covert ops pilot  |
| Blops + Jump Freighter (and a Deluge)   | 1 freighter hold, no packed haulers                                                          | 8 LY, any low or null security system | docks                           | the Deluge, from home |

A freighter hold comes from the Ships settings: the hull (Rhea, Anshar, Ark or
Nomad), 5% for each level of the freighter skill of its race, and three cargo
expanders (none, Expanded Cargohold II or ORE Expanded Cargohold), which
multiply. The default is a Rhea at level 5 with three Expanded Cargohold II:
373,080 m³.

In the two black ops kinds the Deluge takes the fuel to the structures. A task
that is more than one Deluge load is not planned in the kind with a covert ops.
The owner has not confirmed how the ships move in the kind with a jump
freighter; the table shows the default.

## Cyno characters

Mission Control can find a cyno character for each jump. The character data
comes from the pilot's Edencom Link account only; the extension never connects
to EVE itself. In Settings, under "Character data", select Edencom Link. When
the pilot is signed in at edencom.link in the same Chrome profile, the extension
reads `/api/character/status` with that session cookie. Without a session, click
"Connect Edencom Link": that opens
`https://edencom.link/account/connect/mission-control` in a window of the
extension, and the extension keeps the token and reads with it.
The site gets only the data, which can be up to 6 hours old. No Central Command data goes to
Edencom Link.

For each jump, the planner selects the character that can be in the
destination with the fewest gates: it is there now, it takes the gates, it does
its clone jump (when the clone is ready), or it goes to its home station by the
death clone. Each character does one clone jump and one death clone at most in
a mission. Turn a character off in Settings to keep it out of the plan.

With no character list, give the number of cyno characters in Settings
("Cyno characters gating from C-J6MT"). They have no names. Each one starts at
home and takes the gates, with no jump clone and no death clone.

## Build for the web

`MC_ORIGIN` sets the site origin that the extension accepts (default `https://mc2.edencom.link`).
`VITE_EXTENSION_ID` sets the extension ID that the site calls.

```bash
pnpm build
MC_ORIGIN=https://mc2.edencom.link pnpm build:extension
```

`dist/` is the static site. The built `index.html` has a strict Content Security Policy.

The extension is written in point-free Ramda. `pnpm build:extension` bundles its two scripts
with Vite into `dist-extension/` (`worker.js`, `confirm.js` and a shared `ramda.js`, not
minified), and copies the content script `panel.js`, which has no imports. Load `dist-extension/`, not `extension/`: Chrome cannot resolve `import 'ramda'`.

The build also writes `dist/sw.js`, a service worker that keeps every file of
the site (the app and `/welcome/`). After the first visit the app starts with
no server. Each build has a new cache name, so a new version replaces the kept
files on the next visit. The worker answers only requests to the site itself
and keeps no data. Before other pilots use the site, get the approval of the
Central Command administrators.

## Deploy

Each push to `main` deploys the site to production with the workflow
`.github/workflows/deploy.yml`: it runs the tests and the lint, then builds and
deploys with the Vercel CLI. It needs the repository secret `VERCEL_TOKEN`. To
deploy again by hand, run the Deploy workflow from the Actions tab.

## Rules

- Do not commit, log or screenshot Central Command data. Use invented names and ids in fixtures.
- The extension accepts only named operations. It is not a general proxy.
