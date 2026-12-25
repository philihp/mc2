# Mission Control

Mission Control plans refueling missions for Goonswarm jump freighter pilots. It reads the open
GSOL citadel fuel tasks from RC2, groups them, and shows missions with steps and a cargo list.

The site is static. It keeps the settings and the last RC2 read in the browser (`localStorage`). No data goes to a server.

## Parts

| Folder         | Contents                                                          |
| -------------- | ----------------------------------------------------------------- |
| `extension/`   | Chrome extension (Manifest V3). It reads RC2 with your RC2 login. |
| `src/rc2/`     | Client for the extension, and conversion of RC2 rows to tasks     |
| `src/planner/` | Pure planning functions: map, distances, gate search, the planner |
| `src/ui/`      | The site (Vite and React). The planner runs in a Web Worker.      |
| `src/demo/`    | An invented scenario for `?demo` and the tests. No RC2 data.      |
| `data/`        | `map.json`: systems, positions and gates                          |
| `test/`        | `node:test` tests with invented fixtures only                     |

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
2. Log in to RC2 in the same Chrome profile.
3. Open the address that `pnpm dev` shows.

Open `/?demo` to see the site with invented data and no extension.

`pnpm plan:demo [tasks] [700000]` prints a plan for invented tasks in the terminal.

## Fly

`#/fly` shows the steps to fly the citadel fuel tasks that you hold: the load,
each jump and each hauler trip, one at a time, with a button to mark each
step done. Fly finds your tasks by your RC2 names (Settings, Pilot). It reads
the exact amounts from the notes of `/api/tasks/active`. The flight and its
marks stay in localStorage until you end it. If you claim more tasks during a
flight, Fly plans the steps that are not done again, from where you are.

## Mission kinds

The header switch selects one of four kinds. Each kind is a set of three
accounts:

| Kind                                   | Fuel goes in                                                                                 | Jumps                                 | Stops                           | Cynos                 |
| -------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------- | --------------------- |
| 2 jump freighters, 1 account for cynos | 2 × 350,000 m³, less the packed Torrent and Deluge                                           | the "Max LY" setting, docks only      | docks                           | cyno characters       |
| 1 jump freighter, 2 accounts for cynos | 350,000 m³, less the packed haulers                                                          | the setting, docks only               | docks                           | cyno characters       |
| Black ops, Deluge, covert ops          | one Deluge infrastructure hold: 30,000 m³ and 10% for each level of Upwell Hauler (Settings) | 8 LY, any low or null security system | any low or null security system | one covert ops pilot  |
| Black ops, jump freighter, Deluge      | 350,000 m³, no packed haulers                                                                | 8 LY, any low or null security system | docks                           | the Deluge, from home |

In the two black ops kinds the Deluge takes the fuel to the structures. A task
that is more than one Deluge load is not planned in the kind with a covert ops.
The owner has not confirmed how the ships move in the kind with a jump
freighter; the table shows the default.

## Cyno characters

Mission Control can find a cyno character for each jump. Select the source of
the character data in Settings, under "Character data":

- **EVE login.** "Add a character" opens the EVE login in a window of the
  extension (PKCE, no client secret). The extension keeps the tokens in its own
  storage and reads location, ship, clones and skills from ESI. The site gets
  only the data. This needs an EVE developer application: set its client ID
  with `MC_EVE_CLIENT_ID=... pnpm build:extension`. The callback of the
  application is `https://<extension id>.chromiumapp.org/eve`, and the scopes
  are in `extension/characters.js`.
- **Edencom Link.** "Connect Edencom Link" opens
  `https://edencom.link/account/connect/mission-control` in a window of the
  extension. The extension keeps the token and reads
  `/api/character/status`. That data can be up to 6 hours old. No RC2 data goes
  to Edencom Link.

For each jump, the planner selects the character that can be in the
destination with the fewest gates: it is there now, it takes the gates, it does
its clone jump (when the clone is ready), or it goes to its home station by the
death clone. Each character does one clone jump and one death clone at most in
a mission. Turn a character off in Settings to keep it out of the plan.

## Build for the web

`MC_ORIGIN` sets the site origin that the extension accepts (default `https://mc2.edencom.link`).
`VITE_EXTENSION_ID` sets the extension ID that the site calls.

```bash
pnpm build
MC_ORIGIN=https://mc2.edencom.link pnpm build:extension
```

`dist/` is the static site. The built `index.html` has a strict Content Security Policy.

The build also writes `dist/sw.js`, a service worker that keeps every file of
the site (the app and `/welcome/`). After the first visit the app starts with
no server. Each build has a new cache name, so a new version replaces the kept
files on the next visit. The worker answers only requests to the site itself
and keeps no data. Before other pilots use the site, get the approval of the
GSOL or RC2 administrators.

## Rules

- Do not commit, log or screenshot RC2 data. Use invented names and ids in fixtures.
- The extension accepts only named operations. It is not a general proxy.
- Do not call `/api/tasks/archived`. It is very large and slow.
