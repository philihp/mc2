// Dispatch for the frack reset shuttle: the pilot, where the pilot starts and
// each system of the route with its fracks.
import { CopyButton, Gray, Grid, Red } from './bits.jsx'
import { duration, n } from './format.js'

const START = {
  here: 'in',
  gates: 'gates from',
  clone: 'jump clone to',
  death: 'death clone to',
}

const plural = (count, word) => `${n(count)} ${word}${count === 1 ? '' : 's'}`

export function ShuttleRoute({ mission, fracks, names, now, unreachable, warning }) {
  const byId = new Map(fracks.map((f) => [f.id, f]))
  const name = (id) => names?.[id] ?? `system ${id}`
  const header = warning && (
    <p>
      <small>
        <Red>{warning}</Red>
      </small>
    </p>
  )
  if (!mission)
    return (
      <>
        <h2>0 fracks</h2>
        {header}
      </>
    )
  const { pilot, start, stops, gates } = mission
  const count = stops.reduce((sum, s) => sum + s.fracks.length, 0)
  return (
    <>
      <h2>{plural(count, 'frack')}</h2>
      <p>
        {plural(stops.length, 'system')} · {plural(gates, 'gate')}
        <br />
        {pilot ? <b>{pilot.name}</b> : <Gray>no pilot</Gray>}: {START[start.move] ?? 'in'}{' '}
        {name(start.systemId)}
      </p>
      {header}
      <p>
        <CopyButton label="copy route" text={() => stops.map((s) => name(s.systemId)).join('\n')} />
      </p>
      <Grid>
        <thead>
          <tr>
            <th align="right">#</th>
            <th align="left">system</th>
            <th align="right">gates</th>
            <th align="left">fracks</th>
          </tr>
        </thead>
        <tbody>
          {stops.map((s, i) => (
            <tr key={s.systemId}>
              <td align="right" valign="top">
                {i + 1}
              </td>
              <td valign="top">
                <b>{name(s.systemId)}</b>
              </td>
              <td align="right" valign="top">
                {s.gates}
              </td>
              <td valign="top">
                {s.fracks.map((id) => {
                  const f = byId.get(id)
                  return (
                    <div key={id}>
                      {f?.name ?? id}
                      {f?.arrival && (
                        <Gray>
                          {' '}
                          · {f.arrival > now ? `in ${duration(f.arrival - now)}` : 'arrived'}
                        </Gray>
                      )}
                    </div>
                  )
                })}
              </td>
            </tr>
          ))}
        </tbody>
      </Grid>
      {unreachable.length > 0 && (
        <p>
          <Red>Not reachable: {unreachable.map((id) => byId.get(id)?.name ?? id).join(', ')}</Red>
        </p>
      )}
    </>
  )
}
