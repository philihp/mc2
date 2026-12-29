// All the numbers that the planner and the fuel rules use. Change them here.
// Values marked [assumed] in the spec are defaults that the owner can change.
import { __, fromPairs, isNil, map, pipe, prop, reject, sum } from 'ramda'

export const VOLUME = {
  fuelBlock: 5,
  magmaticGas: 0.01,
}

// Fuel amounts for each task. See spec section 5.
export const FUEL = {
  metenox: {
    type: 'Metenox Moon Drill',
    fullBlocks: 8000, // [inferred]
    blocksPerHour: 5, // [inferred]
    fullGas: 500000,
  },
  fixedBlocks: {
    'Ansiblex Jump Bridge': 45000,
    'Pharolux Cyno Beacon': 15000,
  },
  blocksPerModule: 15000,
  researchServices: [
    'Blueprint Copying',
    'Material Efficiency Research',
    'Time Efficiency Research',
  ],
}

export const DOCKABLE_TYPE = /\b(Astrahus|Fortizar|Keepstar|Raitaru|Azbel|Sotiyo|Athanor|Tatara)\b/

export const DO_NOT_USE = /do not use/i

export const DAY = 86400000
export const HOUR = 3600000

// Open task rule: whole days of fuel less than this.
export const OPEN_TASK_DAYS = 7
// A mission is urgent when a structure has less than this many days of fuel.
export const URGENT_DAYS = 4

export const MAX_SECURITY = 0.45

// The cargo hold of a jump freighter: the hold of the hull, 5% more for each
// level of the freighter skill of its race, and the cargo expanders in its
// three low slots, which multiply (the owner, 2026-12-27). The values are from
// the ship and module types in ESI.
export const FREIGHTERS = {
  Rhea: { hold: 144000, skill: 'Caldari Freighter' },
  Anshar: { hold: 137500, skill: 'Gallente Freighter' },
  Ark: { hold: 135000, skill: 'Amarr Freighter' },
  Nomad: { hold: 132000, skill: 'Minmatar Freighter' },
}
export const EXPANDERS = {
  none: { name: 'none', factor: 1 },
  t2: { name: 'Expanded Cargohold II', factor: 1.275 },
  ore: { name: 'ORE Expanded Cargohold', factor: 1.29 },
}
export const LOW_SLOTS = 3
export const DEFAULT_FREIGHTER = { freighter: 'Rhea', freighterLevel: 5, expander: 't2' }
export const freighterHold = (settings = {}) => {
  const { freighter, freighterLevel, expander } = {
    ...DEFAULT_FREIGHTER,
    ...reject(isNil, settings),
  }
  return Math.floor(
    (FREIGHTERS[freighter] ?? FREIGHTERS[DEFAULT_FREIGHTER.freighter]).hold *
      (1 + 0.05 * freighterLevel) *
      (EXPANDERS[expander] ?? EXPANDERS[DEFAULT_FREIGHTER.expander]).factor ** LOW_SLOTS,
  )
}
// The hold with the default ship, skill and expanders: 373,080 m³.
export const FREIGHTER_HOLD = freighterHold()

// The infrastructure hold of each hauler, and 10% more for each level of
// Upwell Hauler (the owner, 2026-12-25 and 2026-12-27). At level 5 the
// Torrent has 90,000 m³ and the Deluge 45,000 m³.
export const BASE_HOLD = { Torrent: 60000, Deluge: 30000 }
export const UPWELL_HAULER = 81032
export const haulerHold = (ship, level) => BASE_HOLD[ship] * (1 + 0.1 * level)
export const delugeHold = (level) => haulerHold('Deluge', level)

// The jump range of a black ops battleship (jump drives at level 5).
export const BLOPS_LY = 8

// The ship types of the mission kinds. The header shows a kind by these marks.
export const SHIPS = {
  jf: 'jump freighter',
  blops: 'black ops',
  deluge: 'Deluge',
  covops: 'covert ops',
  cyno: 'account for cynos',
  shuttle: 'shuttle',
}

// The four mission kinds (the owner, 2026-12-25). Each kind is a set of three
// accounts. Only a kind with a black ops has a Deluge, because the Deluge can
// go with the black ops through its conduit. The other kinds have the
// Torrent, which holds more (the owner, 2026-12-27). The planner takes the kind id and gets its rules from here:
//   freighters  jump freighters that carry the fuel
//   packed      the freighter carries its haulers, packed
//   anywhere    a stop can be any low or null security system (a covert
//               cyno), not only a system with a friendly dock
//   midpoints   'any': a jump between stops can end in any low or null
//               security system (a black ops cyno); 'docks': only in a system
//               with a friendly dock
//   haulers     the ships that take the fuel from the stop to the structures
//   maxLy       jump range, or null for the setting (jump freighters)
//   cynos       who lights the cynos: 'characters' (the cyno characters),
//               'one' (one covert ops pilot does all the cyno moves) or
//               'deluge' (the Deluge takes the gates; no cyno characters)
export const KINDS = [
  {
    id: 'jf1',
    name: '1 Jump Freighter',
    ships: ['jf', 'cyno', 'cyno'],
    freighters: 1,
    packed: true,
    anywhere: false,
    midpoints: 'docks',
    haulers: ['Torrent'],
    maxLy: null,
    cynos: 'characters',
    planned: true,
  },
  {
    id: 'jf2',
    name: '2 Jump Freighters',
    ships: ['jf', 'jf', 'cyno'],
    freighters: 2,
    packed: true,
    anywhere: false,
    midpoints: 'docks',
    haulers: ['Torrent'],
    maxLy: null,
    cynos: 'characters',
    planned: true,
  },
  {
    id: 'blops-covops',
    name: 'Blops + Deluge',
    ships: ['blops', 'deluge', 'covops'],
    freighters: 0,
    packed: false,
    anywhere: true,
    midpoints: 'any',
    haulers: ['Deluge'],
    maxLy: BLOPS_LY,
    cynos: 'one',
    planned: true,
  },
  {
    id: 'blops-jf',
    name: 'Blops + Jump Freighter',
    ships: ['blops', 'jf', 'deluge'],
    freighters: 1,
    packed: false,
    anywhere: false,
    midpoints: 'any',
    haulers: ['Deluge'],
    maxLy: BLOPS_LY,
    cynos: 'deluge',
    planned: true,
  },
  // One shuttle visits every frack (the owner, 2026-12-28). It carries no
  // fuel and has its own planner (src/shuttle/plan.js); the pilot is a
  // character of the shuttle corporation near the fracks.
  {
    id: 'shuttle',
    name: 'Shuttle: frack reset',
    ships: ['shuttle'],
    freighters: 0,
    shuttle: true,
    planned: true,
  },
]

export const DEFAULT_KIND = 'jf1'

// The corporation of the frack reset shuttle pilots (the owner, 2026-12-28).
export const SHUTTLE_CORPORATION = 98718076

export const kindById = (id) => KINDS.find((k) => k.id === id)

// A mission card shows the time left when it is less than this many days.
export const SHOW_LEFT_DAYS = 5

// Packaged volume of each hauler that goes in the freighter.
export const PACKAGED = { Torrent: 20000, Deluge: 20000 }

export const DEFAULT_SETTINGS = {
  kind: DEFAULT_KIND,
  maxGates: 2,
  maxLy: 10,
  home: 'C-J6MT',
  returnVia: 'R4N-LD', // a system that the route goes through on the way home (empty: none)
  beamWidth: 60,
  maxMissionTasks: 8,
  nodeLimit: 200000,
  upwellHauler: 5, // level of Upwell Hauler of the hauler pilots
  ...DEFAULT_FREIGHTER,
}

// The haulers that go packed in the freighter of a kind, and their space.
export const packedHaulers = (kind) => (kind?.packed ? kind.haulers : [])
const packedSpace = pipe(packedHaulers, map(prop(__, PACKAGED)), sum)

// The fuel that one mission of a kind carries: its freighters, less the
// packed haulers; with no freighter, one Deluge load.
export const fuelCapacity = (settings) => {
  const kind = kindById(settings.kind)
  if (!kind?.planned) throw new Error(`no planner rules for the mission kind ${settings.kind}`)
  if (kind.freighters === 0) return delugeHold(settings.upwellHauler ?? 5)
  return kind.freighters * freighterHold(settings) - packedSpace(kind)
}

// The hold of one freighter of a mission, from the capacity that the plan kept.
export const missionFreighterHold = (mission) => {
  const kind = kindById(mission.kind)
  return kind?.freighters ? (mission.capacity + packedSpace(kind)) / kind.freighters : null
}

// The holds of the haulers of a kind, with the skill of the pilot.
export const haulerHolds = (settings) =>
  fromPairs(
    map(
      (ship) => [ship, haulerHold(ship, settings.upwellHauler ?? 5)],
      kindById(settings.kind)?.haulers ?? [],
    ),
  )
