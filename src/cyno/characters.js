// The cyno characters, in one shape from either source: the EVE logins in the
// extension (raw ESI answers) or the pilot's Edencom Link account (its stored
// copy). Pure.
//
// Character: { id, name, systemId, docked, shipType, homeSystemId,
//              cloneSystemIds, nextCloneJumpAt, pulledAt }

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))

// One character of GET edencom.link/api/character/status.
export const fromEdencom = (c) => ({
  id: Number(c.character_id),
  name: c.name ?? String(c.character_id),
  systemId: num(c.position?.system_id),
  systemName: c.position?.system_name ?? null,
  docked: c.position?.docked?.location_name ?? null,
  shipType: c.ship?.type_name ?? null,
  homeSystemId: num(c.clones?.home?.system_id),
  cloneSystemIds: (c.clones?.jump_clones ?? []).map((j) => num(j.system_id)).filter(Boolean),
  nextCloneJumpAt: c.clones?.next_clone_jump_at ?? null,
  pulledAt: c.position?.pulled_at ?? null,
})

export const edencomCharacters = (answer) => (answer?.characters ?? []).map(fromEdencom)

// The cooldown of a clone jump: 24 h less one hour for each level of
// Infomorph Synchronizing (skill 33399).
const INFOMORPH_SYNCHRONIZING = 33399
const HOUR = 3600000

// One character from the extension's ESI answers:
// { id, name, location, ship, clones, skills, places, pulledAt }, where places
// maps a station or structure id to its system id.
export const fromEsi = (c) => {
  const places = c.places ?? {}
  const systemOf = (locationId) => num(places[locationId])
  const sync =
    c.skills?.skills?.find((s) => s.skill_id === INFOMORPH_SYNCHRONIZING)?.active_skill_level ?? 0
  const last = c.clones?.last_clone_jump_date ? Date.parse(c.clones.last_clone_jump_date) : null
  return {
    id: Number(c.id),
    name: c.name ?? String(c.id),
    systemId: num(c.location?.solar_system_id),
    systemName: null,
    docked: null,
    shipType: c.ship?.ship_name ?? null,
    homeSystemId: c.clones?.home_location ? systemOf(c.clones.home_location.location_id) : null,
    cloneSystemIds: (c.clones?.jump_clones ?? [])
      .map((j) => systemOf(j.location_id))
      .filter(Boolean),
    nextCloneJumpAt: last === null ? null : new Date(last + (24 - sync) * HOUR).toISOString(),
    pulledAt: c.pulledAt ?? null,
  }
}

export const esiCharacters = (answer) => (answer ?? []).map(fromEsi)
