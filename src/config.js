// All the numbers that the planner and the fuel rules use. Change them here.
// Values marked [assumed] in the spec are defaults that the owner can change.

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

// One jump freighter carries this much.
export const FREIGHTER_HOLD = 350000

// The infrastructure hold of the Deluge: 30,000 m³, and 10% more for each
// level of Upwell Hauler (the owner, 2026-12-25). 45,000 m³ at level 5.
export const DELUGE_BASE_HOLD = 30000
export const UPWELL_HAULER = 81032
export const delugeHold = (level) => DELUGE_BASE_HOLD * (1 + 0.1 * level)

// The jump range of a black ops battleship (jump drives at level 5).
export const BLOPS_LY = 8

// The ship types of the mission kinds. The header shows a kind by these marks.
export const SHIPS = {
  jf: 'jump freighter',
  blops: 'black ops',
  deluge: 'Deluge',
  covops: 'covert ops',
  cyno: 'account for cynos',
}

// The four mission kinds (the owner, 2026-12-25). Each kind is a set of three
// accounts. The planner takes the kind id and gets its rules from here:
//   freighters  jump freighters that carry the fuel
//   packed      the freighter carries the two packed haulers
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
    id: 'jf2',
    name: '2 jump freighters, 1 account for cynos',
    ships: ['jf', 'jf', 'cyno'],
    freighters: 2,
    packed: true,
    anywhere: false,
    midpoints: 'docks',
    haulers: ['Torrent', 'Deluge'],
    maxLy: null,
    cynos: 'characters',
    planned: true,
  },
  {
    id: 'jf1',
    name: '1 jump freighter, 2 accounts for cynos',
    ships: ['jf', 'cyno', 'cyno'],
    freighters: 1,
    packed: true,
    anywhere: false,
    midpoints: 'docks',
    haulers: ['Torrent', 'Deluge'],
    maxLy: null,
    cynos: 'characters',
    planned: true,
  },
  {
    id: 'blops-covops',
    name: 'Black ops, Deluge, covert ops',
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
    name: 'Black ops, jump freighter, Deluge',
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
]

export const DEFAULT_KIND = 'jf1'

export const kindById = (id) => KINDS.find((k) => k.id === id)

// A mission card shows the time left when it is less than this many days.
export const SHOW_LEFT_DAYS = 5

// Packaged volume of each hauler that goes in the freighter.
export const PACKAGED = { Torrent: 20000, Deluge: 20000 }

export const DEFAULT_SETTINGS = {
  kind: DEFAULT_KIND,
  haulerSpace: 40000, // packaged Torrent + Deluge, 20,000 m³ each
  holds: { Torrent: 60000, Deluge: 30000 },
  maxGates: 2,
  maxLy: 10,
  home: 'C-J6MT',
  returnVia: '', // optional: a system that the route goes through on the way home
  beamWidth: 60,
  maxMissionTasks: 8,
  nodeLimit: 200000,
  upwellHauler: 5, // level of Upwell Hauler of the Deluge pilot
}

// The fuel that one mission of a kind carries: its freighters, less the two
// packed haulers; with no freighter, one Deluge load.
export const fuelCapacity = (settings) => {
  const kind = kindById(settings.kind)
  if (!kind?.planned) throw new Error(`no planner rules for the mission kind ${settings.kind}`)
  if (kind.freighters === 0) return delugeHold(settings.upwellHauler ?? 5)
  return kind.freighters * FREIGHTER_HOLD - (kind.packed ? settings.haulerSpace : 0)
}

// The holds of the haulers of a kind. The Deluge alone (black ops kinds) has
// its infrastructure hold with the skill.
export const haulerHolds = (settings) => {
  const kind = kindById(settings.kind)
  return kind?.packed === false
    ? { Deluge: delugeHold(settings.upwellHauler ?? 5) }
    : settings.holds
}
