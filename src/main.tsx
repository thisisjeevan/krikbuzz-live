import { Alerts } from './Alerts'
import React, { useState, useRef, useEffect, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Radio,
  ChartNoAxesCombined,
  Target,
  MessagesSquare,
  UserRound,
  ChevronDown,
  Maximize,
  RotateCcw,
  Video,
  MapPin,
  X,
  Activity,
  ChevronLeft,
  ChevronRight,
  LogOut,
} from 'lucide-react'
import '@fontsource-variable/inter/index.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow/latin-800-italic.css'
import './style.css'
import { api, useLive } from './live'
import { Card, Dot, Arena, Ask, Chat, Vision, Feed, type User } from './Panels'
import { Crest } from './Crest'
import { teams, rr, overs, status, type Ball } from './cricket'
const Stadium = lazy(() => import('./Stadium'))
class Guard extends React.Component<{ children: React.ReactNode; fallback: React.ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
function Field({ b }: { b: Ball }) {
  return (
    <svg className="field" viewBox="-90 -76 180 152">
      <ellipse rx="88" ry="72" stroke="#a3ffcc" fill="#1d643e" />
      <ellipse rx="42" ry="35" fill="#31764a" strokeDasharray="2 2" stroke="#d6fba6" />
      <rect x="-3" y="-14" width="6" height="28" fill="#dac28c" />
      {[
        [0, -18],
        [10, -28],
        [-24, -32],
        [0, 11],
        [-46, -4],
        [65, 0],
        [4, 47],
        [20, 19],
        [-19, 25],
        [48, -28],
        [-41, 36],
      ].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2.8" fill="#fbba3a" stroke="#fff" />
      ))}
      <path
        d={
          'M0 -10 l' +
          Math.sin(b.shot.angle) * b.shot.distance +
          ' ' +
          Math.cos(b.shot.angle) * b.shot.distance
        }
        stroke="white"
        strokeWidth="1.3"
      />
      <text y="63" fill="white" fontSize="6" textAnchor="middle">
        2D · {b.batter} · {b.result}
      </text>
    </svg>
  )
}
function Broadcast({
  b,
  events,
  replay,
  select,
  live,
}: {
  live: boolean
  b: Ball
  events: Ball[]
  replay: number
  select: (n: number) => void
}) {
  const [camera, set] = useState(0),
    [open, menu] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const fallback = <Field b={b} />
  return (
    <div className="broadcast" ref={box}>
      <Guard fallback={fallback}>
        <Suspense fallback={fallback}>
          {camera === 2 ? (
            fallback
          ) : (
            <Stadium replay={replay} b={b} tactical={camera === 1} onFail={() => set(2)} />
          )}
        </Suspense>
      </Guard>
      <div className="overlay">
        <span className="badge">
          <i />
          {replay ? 'REPLAY' : !live ? 'LAST VIEW' : camera === 2 ? 'FIELD VIEW' : 'LIVE VIEW'}
        </span>
        <div className="camera">
          <button onClick={() => menu(!open)}>
            <Video size={16} />
            {['Broadcast', 'Tactical', 'Lightweight'][camera]} <ChevronDown size={14} />
          </button>
          {open && (
            <div>
              {['Broadcast', 'Tactical', 'Lightweight'].map((label, i) => (
                <button
                  key={label}
                  onClick={() => {
                    set(i)
                    menu(false)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          title="Full screen"
          onClick={() =>
            document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.()
          }
        >
          <Maximize size={16} />
        </button>
      </div>
      <div className="bottom">
        {replay ? (
          <>
            <button
              aria-label="Previous delivery"
              disabled={replay <= events[0].seq}
              onClick={() => select(replay - 1)}
            >
              <ChevronLeft />
            </button>
            <span>
              {b.state.runs}/{b.state.wickets} · {overs(b.state.legal)}
            </span>
            <button
              aria-label="Next delivery"
              disabled={replay >= events.at(-1)!.seq}
              onClick={() => select(replay + 1)}
            >
              <ChevronRight />
            </button>
            <button onClick={() => select(0)}>Go live</button>
          </>
        ) : (
          <>
            <span className="versus">
              {b.bowler} <small>to</small> {b.batter}
            </span>
            <button onClick={() => select(b.seq)}>
              <RotateCcw size={15} /> Replay
            </button>
          </>
        )}
      </div>
    </div>
  )
}
function Score({ events }: { events: Ball[] }) {
  const b = events.at(-1)!,
    s = b.state
  return (
    <section className="panel score">
      <div className="teams">
        {teams.map((t, i) => {
          const a = events.filter((e) => e.innings === i + 1).at(-1)?.state
          return (
            <React.Fragment key={t.code}>
              {i === 1 && (
                <div className="middle">
                  <strong>VS</strong>
                  <small>{s.innings === 1 ? '1st' : '2nd'} innings</small>
                </div>
              )}
              <div className={'team team' + i}>
                <Crest wolf={!i} />
                <div>
                  <h1>{t.name}</h1>
                  {a ? (
                    <div className="runs" aria-live="polite">
                      {a.runs}/{a.wickets} <small>({overs(a.legal)})</small>
                    </div>
                  ) : (
                    <div className="waiting">Yet to bat</div>
                  )}
                </div>
              </div>
            </React.Fragment>
          )
        })}
      </div>
      <div className="strip">
        <span>{status(s)}</span>
        <span>
          CRR <b>{rr(s.runs, s.legal)}</b>
        </span>
        {!!s.target && !s.done && (
          <span>
            RRR <b>{rr(s.target - s.runs, 120 - s.legal)}</b>
          </span>
        )}
        <div className="recent">
          <small>This over</small>
          {events
            .filter((v) => v.innings === b.innings && v.over === b.over)
            .slice(-9)
            .map((v) => (
              <Dot key={v.seq} b={v} />
            ))}
          {Array.from({ length: Math.max(0, 6 - (b.complete ? 6 : s.legal % 6)) }, (_, i) => (
            <span key={i} className="dot empty" />
          ))}
        </div>
      </div>
    </section>
  )
}
function Login({ done }: { done: (u: User) => void }) {
  const [signup, mode] = useState(false),
    [err, error] = useState(''),
    [busy, wait] = useState(false)
  return (
    <form
      className="login stack"
      onSubmit={async (e) => {
        e.preventDefault()
        wait(true)
        try {
          const r = await api(
            '/api/auth/' + (signup ? 'signup' : 'login'),
            Object.fromEntries(new FormData(e.currentTarget)),
          )
          sessionStorage.token = r.token
          done(r.user)
        } catch (e: any) {
          error(e.message)
        } finally {
          wait(false)
        }
      }}
    >
      <h2>{signup ? 'Create account' : 'Log in'}</h2>
      {signup && (
        <input
          required
          name="name"
          minLength={2}
          maxLength={24}
          pattern="[a-zA-Z0-9_ ]+"
          placeholder="Display name"
          aria-label="Display name"
        />
      )}
      <input required name="email" placeholder="Email" type="email" aria-label="Email" />
      <input
        required
        name="password"
        type="password"
        minLength={8}
        placeholder="Password · 8 or more characters"
        aria-label="Password"
      />
      {err && <p role="alert">{err}</p>}
      <button className="primary" disabled={busy}>
        {signup ? 'Sign up' : 'Log in'}
      </button>
      <button
        type="button"
        onClick={() => {
          error('')
          mode(!signup)
        }}
      >
        {signup ? 'Already a fan? Log in' : 'New fan? Create account'}
      </button>
    </form>
  )
}
const pages = ['Live Match', 'Vision', 'Predictions', 'Fan Zone'],
  icons = [Radio, ChartNoAxesCombined, Target, MessagesSquare]
function App() {
  const { events, connection, refresh, chat, stream, messages, ranking } = useLive()
  const [page, go] = useState(0),
    [modal, show] = useState(''),
    [user, auth] = useState<User>(),
    [replay, seek] = useState(0)
  const dialog = useRef<HTMLDialogElement>(null)
  const b = events.at(-1)!,
    selected = events.find((e) => e.seq === replay)
  const login = () => show('account')
  useEffect(() => {
    if (sessionStorage.token)
      api('/api/me')
        .then(auth)
        .catch(() => sessionStorage.removeItem('token'))
  }, [])
  useEffect(() => {
    if (modal) dialog.current?.showModal()
    else dialog.current?.close()
  }, [modal])
  useEffect(() => {
    if (replay && !selected) seek(0)
  }, [events])
  function select(n: number) {
    if (page) window.scrollTo(0, 0)
    go(0)
    seek(n)
  }
  const social = { user, login, refresh, stream, ranking }
  return (
    <>
      <header>
        <div className="wrap">
          <button className="brand" onClick={() => select(0)}>
            <img width="34" src="/mark.svg" alt="" />
            Krikbuzz <span>LIVE</span>
          </button>
          <nav>
            {pages.map((p, i) => {
              const Icon = icons[i]
              return (
                <button
                  key={p}
                  className={page === i ? 'active' : ''}
                  onClick={() => {
                    go(i)
                    seek(0)
                    window.scrollTo(0, 0)
                  }}
                >
                  <Icon size={18} />
                  {p}
                </button>
              )
            })}
          </nav>
          <button className="account" onClick={login}>
            <UserRound size={17} />
            {user?.name || 'Log in'}
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="meta">
          <span className={'badge ' + (connection === 'Live' ? 'on' : '')} role="status">
            <i />
            {connection}
          </span>
          <button onClick={() => show('matches')}>
            T20 Series <ChevronDown size={14} />
          </button>
          <small>Match {b?.cycle || '…'} · Simulation</small>
          <span className="venue">
            <MapPin size={15} /> Meridian Oval
          </span>
        </div>
        {b ? (
          <>
            {connection !== 'Live' && (
              <small>Last score received {new Date(b.ts).toLocaleString()}</small>
            )}
            <Score events={events} />
            <div className="grid">
              <div className="stack">
                {page === 0 ? (
                  <>
                    <Broadcast
                      live={connection === 'Live'}
                      b={selected || b}
                      events={events}
                      replay={selected ? replay : 0}
                      select={select}
                    />
                    <section className="panel pad">
                      <h2>
                        <Activity /> On the field
                      </h2>
                      <Card mini s={b.state} />
                    </section>
                    <Alerts />
                    <Arena compact {...social} s={b.state} />
                  </>
                ) : page === 1 ? (
                  <Vision events={events} select={select} />
                ) : page === 2 ? (
                  <Arena {...social} s={b.state} />
                ) : (
                  <Chat user={user} login={login} refresh={chat} messages={messages} stream={stream} />
                )}
              </div>
              <aside className="stack">
                {page === 0 && <Feed events={events} select={select} />}
                <Ask />
                {page !== 0 && <Feed events={events} select={select} />}
              </aside>
            </div>
          </>
        ) : (
          <p>
            {connection === 'Offline'
              ? 'Connect to load your first match.'
              : 'Connecting to Meridian Oval…'}
          </p>
        )}
      </main>
      <dialog ref={dialog} onCancel={() => show('')}>
        <button className="close" aria-label="Close" onClick={() => show('')}>
          <X size={18} />
        </button>
        {modal === 'account' ? (
          user ? (
            <div className="stack">
              <h2>{user.name}</h2>
              <button
                onClick={() => {
                  go(2)
                  show('')
                }}
              >
                View prediction history
              </button>
              {user.role === 'admin' && (
                <button onClick={() => api('simulate', {})}>Advance one ball</button>
              )}
              <button
                onClick={() => {
                  sessionStorage.removeItem('token')
                  auth(undefined)
                  show('')
                }}
              >
                <LogOut size={16} /> Log out
              </button>
            </div>
          ) : (
            <Login
              done={(u) => {
                auth(u)
                show('')
              }}
            />
          )
        ) : (
          <div className="stack">
            <h2>Matches</h2>
            <button
              onClick={() => {
                select(0)
                show('')
              }}
            >
              Coastal Wolves vs Metro Falcons · T20
            </button>
          </div>
        )}
      </dialog>
    </>
  )
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
createRoot(document.getElementById('root')!).render(<App />)
