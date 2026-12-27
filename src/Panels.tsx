import { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  ArrowUp,
  Mic,
  Send,
  Trophy,
  Target,
  ChevronRight,
  Radio,
  MessagesSquare,
  History,
} from 'lucide-react'
import { api } from './live'
import { teams, bucket, rr, overs, windowFor, line, type Ball, type State } from './cricket'
export type User = { name: string; id: string; role: string }
export function Dot({ b }: { b: Ball }) {
  return <span className={'dot d' + b.result}>{b.result === '0' ? '•' : b.result}</span>
}
export function Card({ s, mini = false }: { s: State; mini?: boolean }) {
  const bowler = Math.floor(s.legal / 6) % 5
  return (
    <div className="stats">
      <table>
        <thead>
          <tr>
            <th>Batter</th>
            <th>R</th>
            <th>B</th>
            <th>4s</th>
            <th>6s</th>
            <th>SR</th>
          </tr>
        </thead>
        <tbody>
          {s.bat.map((p, i) =>
            mini && (s.done || (i !== s.striker && i !== s.other)) ? null : (
              <tr key={i}>
                <td>
                  {p.name}
                  {i === s.striker && !s.done && <em> * </em>}
                  {!mini && (
                    <small>
                      {p.out
                        ? 'b ' + p.out
                        : p.balls || (!s.done && [s.striker, s.other].includes(i))
                          ? 'Not out'
                          : 'Yet to bat'}
                    </small>
                  )}
                </td>
                <td>{p.runs}</td>
                <td>{p.balls}</td>
                <td>{p.fours}</td>
                <td>{p.sixes}</td>
                <td>{p.balls ? ((100 * p.runs) / p.balls).toFixed(1) : '—'}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {!mini && (
        <p>
          Extras {s.extras} · Total {s.runs}/{s.wickets} ({overs(s.legal)})
        </p>
      )}
      <table>
        <thead>
          <tr>
            <th>Bowler</th>
            <th>O</th>
            <th>R</th>
            <th>W</th>
            <th>EX</th>
            <th>Econ</th>
          </tr>
        </thead>
        <tbody>
          {s.bowl.map((p, i) =>
            mini && i !== bowler ? null : (
              <tr key={p.name}>
                <td>{p.name}</td>
                <td>{overs(p.balls)}</td>
                <td>{p.runs}</td>
                <td>{p.wickets}</td>
                <td>{p.extras}</td>
                <td>{rr(p.runs, p.balls)}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
    </div>
  )
}
export function Feed({ events, select }: { events: Ball[]; select: (n: number) => void }) {
  const [tab, set] = useState(0),
    [innings, choose] = useState(0)
  const b = events.at(-1)!
  const inn = events.filter((a) => a.innings === (innings || b.innings)).at(-1) || b
  return (
    <section className="panel feed">
      <div className="tabs">
        {['Commentary', 'Scorecard'].map((t, i) => (
          <button key={t} className={tab === i ? 'active' : ''} onClick={() => set(i)}>
            {t}
          </button>
        ))}
        <Radio size={18} />
      </div>
      <div className="scroll">
        {tab ? (
          <>
            {b.innings === 2 && (
              <div className="toggle">
                {teams.map((t, i) => (
                  <button
                    className={inn.innings === i + 1 ? 'selected' : ''}
                    onClick={() => choose(i + 1)}
                    key={i}
                  >
                    {t.code}
                  </button>
                ))}
              </div>
            )}
            <Card s={inn.state} />
          </>
        ) : (
          <>
            {events
              .slice()
              .reverse()
              .map((a) => (
                <div key={a.seq}>
                  {a.recap && (
                    <div className="recap">
                      <h3>Innings recap</h3>
                      <small>{a.source}</small>
                      {a.recap.map((v) => (
                        <p key={v}>{v}</p>
                      ))}
                    </div>
                  )}
                  {a.complete && (
                    <div className="end">
                      End of over {a.over} <b>{a.state.overRuns} runs</b>
                      <strong>
                        {a.state.runs}/{a.state.wickets}
                      </strong>
                    </div>
                  )}
                  <button className="event" onClick={() => select(a.seq)} title="Replay this ball">
                    <div>
                      <small>
                        {a.over - 1}.{a.ball}
                      </small>
                      <Dot b={a} />
                    </div>
                    <div>
                      <b>
                        {a.bowler} <span>to</span> {a.batter}
                      </b>
                      <p>{(a.commentary || line(a)).replace(/^.*?(\. | — )/, '')}</p>
                      {a.source?.startsWith('AI') && <small>{a.source}</small>}
                    </div>
                  </button>
                </div>
              ))}
          </>
        )}
      </div>
      <small className="source">
        {tab ? 'Innings ' + inn.innings : (b.source || 'Match engine') + ' · Select a ball to replay'}
      </small>
    </section>
  )
}
export function Ask() {
  const [q, set] = useState(''),
    [result, answer] = useState<any>(),
    [busy, wait] = useState(false)
  const Speech = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  const [listening, listen] = useState(false)
  function mic() {
    try {
      const r = new Speech()
      r.lang = 'en-IN'
      r.onresult = (e: any) => set(e.results[0][0].transcript)
      r.onend = () => listen(false)
      r.onerror = () => answer({ answer: 'Microphone unavailable. Type your question below.' })
      r.start()
      listen(true)
    } catch {
      listen(false)
    }
  }
  async function submit(question: string) {
    if (!question.trim() || busy) return
    set(question)
    wait(true)
    try {
      answer(await api('ask', { question }))
    } catch (e: any) {
      answer({ answer: e.message })
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel pad ask">
      <h2>
        <Sparkles /> Ask the Match
      </h2>
      {result && (
        <div className="response" aria-live="polite">
          {result.answer}
          {result.evidence?.length > 0 && (
            <small>
              {result.source} · Cycle {result.cycle} · Balls #{result.evidence.join('–#')}
            </small>
          )}
        </div>
      )}
      <div className="chips">
        {['Top scorer?', 'Run rate?', 'Best over?'].map((t) => (
          <button key={t} onClick={() => submit(t)}>
            {t}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(q)
        }}
        className="input"
      >
        <input
          aria-label="Match question"
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder={listening ? 'Listening…' : 'Ask about this match…'}
        />
        {Speech && (
          <button type="button" onClick={mic} aria-label="Voice input">
            <Mic size={17} />
          </button>
        )}
        <button className="primary" aria-label="Ask" disabled={busy}>
          {busy ? '…' : <ArrowUp size={18} />}
        </button>
      </form>
    </section>
  )
}
type Social = {
  user?: User
  login: () => void
  refresh: number
  stream?: boolean
  messages?: any[]
  ranking?: any
}
export function Chat({ user, login, refresh, stream, messages = [] }: Social) {
  const [history, update] = useState<any[]>([]),
    [msg, set] = useState(''),
    [err, error] = useState(''),
    [busy, wait] = useState(false)
  const list = Array.from(new Map([...history, ...messages].map((m) => [m.id, m])).values())
    .sort((a, b) => a.ts - b.ts)
    .slice(-60)
  const ref = useRef<HTMLDivElement>(null)
  async function load() {
    try {
      update((await api('chat')).messages)
    } catch {
      error('Could not refresh messages.')
    }
  }
  useEffect(() => {
    load()
    if (stream) return
    const t = setInterval(load, 12000)
    return () => clearInterval(t)
  }, [refresh, stream])
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight
  }, [list.length, list.at(-1)?.id])
  return (
    <section className="panel pad">
      <h2>
        <MessagesSquare /> Fan Zone
      </h2>
      <small>Moderated chat · Five messages per ten seconds</small>
      <div ref={ref} className="messages">
        {!list.length && <p>Start the conversation with a cheer for your team.</p>}
        {list.map((m) => (
          <div key={m.id}>
            <em>{m.name}</em> <small>{new Date(m.ts).toLocaleTimeString()}</small>
            <p>{m.message}</p>
          </div>
        ))}
      </div>
      {err && <p role="alert">{err}</p>}
      {user ? (
        <form
          className="input"
          onSubmit={async (e) => {
            e.preventDefault()
            wait(true)
            error('')
            try {
              await api('chat', { message: msg })
              set('')
              if (!stream) load()
            } catch (e: any) {
              error(e.message)
            } finally {
              wait(false)
            }
          }}
        >
          <input
            aria-label="Message"
            maxLength={240}
            placeholder="Cheer for your team…"
            value={msg}
            onChange={(e) => set(e.target.value)}
          />
          <button disabled={busy} className="primary" aria-label="Send">
            <Send size={18} />
          </button>
        </form>
      ) : (
        <button onClick={login} className="primary">
          Log in to chat
        </button>
      )}
    </section>
  )
}
export function Arena({
  user,
  login,
  refresh,
  s,
  compact = false,
  stream,
  ranking,
}: { s: State; compact?: boolean } & Social) {
  const [me, profile] = useState<any>(),
    [lb, board] = useState<any[]>([]),
    [err, error] = useState('')
  const n = windowFor(s)
  function update() {
    if (!compact)
      api('leaderboard')
        .then((r) => board(r.leaderboard))
        .catch(() => error('Rankings unavailable'))
    if (user)
      api('/api/profile')
        .then(profile)
        .catch(() => error('Please sign in again.'))
  }
  useEffect(() => {
    update()
    error('')
  }, [refresh, user?.id, s.cycle, stream, stream ? 0 : s.innings, stream ? 0 : n?.over])
  useEffect(() => {
    if (!ranking || ranking.cycle !== s.cycle) return
    board(ranking.leaderboard)
    // Personal results need a refresh only if a pending prediction could have settled.
    if (
      user &&
      me?.picks.some(
        (v: any) =>
          v.points === null &&
          v.cycle === s.cycle &&
          (v.innings < s.innings ||
            (v.innings === s.innings && (s.done || v.ov <= Math.floor(s.legal / 6)))),
      )
    ) {
      api('/api/profile')
        .then(profile)
        .catch(() => error('Please sign in again.'))
    }
  }, [ranking])
  const rank = lb.find((p) => user?.id === p.id)?.rank
  const pick = me?.picks.find(
    (p: any) => p.cycle === n?.cycle && p.innings === n?.innings && p.ov === n?.over,
  )
  async function choose(bucket: string) {
    if (!user) return login()
    try {
      await api('predictions', { ...n, bucket })
      error('')
      update()
    } catch (e: any) {
      error(e.message)
    }
  }
  return (
    <div className="stack">
      <section className="panel pad">
        <h2>
          <Target /> Prediction Arena
        </h2>
        {n ? (
          <>
            <p>
              How many runs in <b>over {n.over}</b> for {teams[n.innings - 1].name}?
            </p>
            <div className="choices">
              {['0-5', '6-10', '11+'].map((v) => (
                <button
                  key={v}
                  disabled={!!pick}
                  className={pick?.bucket === v ? 'selected' : ''}
                  onClick={() => choose(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            <small>
              {pick
                ? 'Prediction saved · ' + pick.bucket
                : 'Locks on the first delivery · Exact +10 · Adjacent +3'}
            </small>
          </>
        ) : (
          <p>Final over in progress. The next window opens after this innings.</p>
        )}
        {err && <p role="alert">{err}</p>}
      </section>
      {!compact && (
        <>
          {user && me && (
            <section className="panel pad">
              <h2>
                <History /> Your predictions
              </h2>
              <p>
                {me.points} pts · {me.accuracy}% exact · {me.streak} streak · Cycle rank{' '}
                {rank ? '#' + rank : '—'}
              </p>
              {!me.played && <small>No scored predictions yet.</small>}
              {me.picks.map((v: any, i: number) => (
                <p className="row" key={i}>
                  Cycle {v.cycle} · Inn {v.innings} · Over {v.ov}
                  <b>{v.bucket}</b>
                  {v.points === null
                    ? 'Pending'
                    : v.points < 0
                      ? 'Void'
                      : bucket(v.actual) + ' · +' + v.points}
                </p>
              ))}
            </section>
          )}
          <section className="panel pad">
            <h2>
              <Trophy /> Leaderboard
            </h2>
            <small>Cycle {s.cycle}</small>
            {!lb.length && <p>Rankings appear when the first predicted over finishes.</p>}
            {lb.map((v) => (
              <p className="row" key={v.id}>
                #{v.rank} {v.name} <b>{v.points} pts</b>
              </p>
            ))}
          </section>
        </>
      )}
    </div>
  )
}
export function Vision({ events, select }: { events: Ball[]; select: (n: number) => void }) {
  const [innings, choose] = useState(0),
    [index, set] = useState(-1),
    [player, filter] = useState('')
  const inn = innings && events.some((v) => v.innings === innings) ? innings : events.at(-1)!.innings
  const all = events.filter((b) => b.innings === inn)
  const pos = index < 0 ? all.length - 1 : Math.min(index, all.length - 1)
  const list = all.slice(0, pos + 1),
    s = list.at(-1)!.state
  const bars = list.filter((b, i) => b.complete || i === pos)
  const shots = list.filter((b) => b.shot.distance && (!player || b.batter === player))
  return (
    <div className="stack">
      <section className="panel pad">
        <h2>
          <History /> Match timeline
        </h2>
        <div className="chips">
          {teams.map((t, i) => (
            <button
              key={i}
              disabled={!events.some((b) => b.innings === i + 1)}
              className={inn === i + 1 ? 'selected' : ''}
              onClick={() => {
                choose(i + 1)
                set(-1)
                filter('')
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
        <button onClick={() => select(list.at(-1)!.seq)}>
          {s.runs}/{s.wickets} at {overs(s.legal)} overs · Replay <ChevronRight size={16} />
        </button>
        <input
          type="range"
          aria-label="Delivery"
          min={0}
          max={all.length - 1}
          value={pos}
          onChange={(e) => set(+e.target.value)}
        />
        <p>
          Partnership {s.stand} ({s.standBalls}) · CRR {rr(s.runs, s.legal)}{' '}
          {s.target && !s.done ? ' · RRR ' + rr(s.target - s.runs, 120 - s.legal) : ''}
        </p>
        <h3>Runs per over</h3>
        <div className="bars">
          {bars.map((b) => (
            <button
              key={b.seq}
              onClick={() => set(all.indexOf(b))}
              style={{
                height:
                  ((b.state.overRuns + 2) / Math.max(20, ...bars.map((x) => x.state.overRuns + 2))) *
                    100 +
                  '%',
              }}
            >
              {b.state.overRuns}
              <small>{b.over}</small>
            </button>
          ))}
        </div>
        <h3>Fall of wickets</h3>
        <div className="chips">
          {s.wickets === 0
            ? 'No wickets yet'
            : list
                .filter((b) => b.result === 'W')
                .map((b) => (
                  <button key={b.seq} onClick={() => select(b.seq)}>
                    {b.batter} · {b.state.runs}/{b.state.wickets} ({overs(b.state.legal)})
                  </button>
                ))}
        </div>
      </section>
      <section className="panel pad">
        <h2>Wagon wheel</h2>
        <select value={player} onChange={(e) => filter(e.target.value)} aria-label="Filter batter">
          <option value="">All batters</option>
          {s.bat.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
        </select>
        <svg className="wheel" viewBox="-80 -80 160 160">
          <circle r="74" fill="#103f34" stroke="#66796e" />
          <circle r="34" fill="none" stroke="#82a398" strokeDasharray="2 4" />
          <rect x="-2" y="-10" width="4" height="20" fill="tan" />
          {shots.map((b) => (
            <line
              key={b.seq}
              onClick={() => select(b.seq)}
              x2={Math.sin(b.shot.angle) * b.shot.distance}
              y2={Math.cos(b.shot.angle) * b.shot.distance}
              stroke={b.runs === 6 ? '#bc93ff' : b.runs === 4 ? '#39f4b4' : '#c8d2e7'}
              strokeWidth="1.3"
            >
              <title>
                {b.batter} · {b.result}
              </title>
            </line>
          ))}
        </svg>
        <small>Simulated shots · Select a line to replay</small>
        <div className="chips">
          {[0, 1, 2, 3, 4, 6].map((n) => (
            <span key={n}>
              {n} runs × {shots.filter((b) => b.runs === n).length}
            </span>
          ))}
        </div>
      </section>
      <section className="panel pad">
        <Card s={s} />
      </section>
    </div>
  )
}
