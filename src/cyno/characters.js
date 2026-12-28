// The cyno characters, in one shape, from the pilot's Edencom Link account
// (its stored copy of EVE). Pure.
//
// Character: { id, name, corporationId, systemId, docked, shipType, homeSystemId,
//              cloneSystemIds, cloneSystemNames, nextCloneJumpAt, pulledAt }

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))

// One character of GET edencom.link/api/character/status.
export const fromEdencom = (c) => ({
  id: Number(c.character_id),
  name: c.name ?? String(c.character_id),
  corporationId: num(c.corporation_id),
  systemId: num(c.position?.system_id),
  systemName: c.position?.system_name ?? null,
  docked: c.position?.docked?.location_name ?? null,
  shipType: c.ship?.type_name ?? null,
  homeSystemId: num(c.clones?.home?.system_id),
  cloneSystemIds: (c.clones?.jump_clones ?? []).map((j) => num(j.system_id)).filter(Boolean),
  cloneSystemNames: (c.clones?.jump_clones ?? [])
    .filter((j) => num(j.system_id))
    .map((j) => j.system_name ?? null),
  nextCloneJumpAt: c.clones?.next_clone_jump_at ?? null,
  pulledAt: c.position?.pulled_at ?? null,
})

export const edencomCharacters = (answer) => (answer?.characters ?? []).map(fromEdencom)
