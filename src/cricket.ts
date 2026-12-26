export const teams = [
  {
    name: 'Coastal Wolves',
    code: 'CW',
    players: [
      'Arin Dev',
      'Kian Rao',
      'Zayn Mehta',
      'Nilay Sen',
      'Ishan Veer',
      'Ray Nair',
      'Ravi Kail',
      'Omar Das',
      'Jay Malik',
      'Leon Lal',
      'Neil Bose',
    ],
  },
  {
    name: 'Metro Falcons',
    code: 'MF',
    players: [
      'Rehan Shah',
      'Arya Roy',
      'Naveen Jai',
      'Ali Noor',
      'Vikram Ray',
      'Eli Kumar',
      'Ash Sethi',
      'Kabir Joshi',
      'Sam Deol',
      'Dev Khanna',
      'Rohan Suri',
    ],
  },
]
export type Item = '0' | '1' | '2' | '3' | '4' | '6' | 'W' | 'Wd' | 'Nb'
export const overs = (n: number) => Math.floor(n / 6) + '.' + (n % 6)
export const rr = (runs: number, balls: number) => (balls ? ((6 * runs) / balls).toFixed(2) : '—')
export const bucket = (r: number) => (r < 6 ? '0-5' : r <= 10 ? '6-10' : '11+')
export function initial(cycle = 1, innings = 1, target = 0) {
  return {
    cycle,
    innings,
    target,
    runs: 0,
    wickets: 0,
    legal: 0,
    overRuns: 0,
    started: false,
    done: false,
    striker: 0,
    other: 1,
    extras: 0,
    stand: 0,
    standBalls: 0,
    free: false,
    bat: teams[innings - 1].players.map((name) => ({
      name,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: '',
    })),
    bowl: teams[2 - innings].players
      .slice(6)
      .map((name) => ({ name, runs: 0, balls: 0, wickets: 0, extras: 0 })),
  }
}
export type State = ReturnType<typeof initial>
export function next(s: State): State {
  return !s.done ? s : s.innings === 1 ? initial(s.cycle, 2, s.runs + 1) : initial(s.cycle + 1)
}
export function windowFor(s: State) {
  const n = next(s),
    over = Math.floor(n.legal / 6) + 1 + Number(n.started)
  return over > 20 ? null : { cycle: n.cycle, innings: n.innings, over }
}
export function deliver(prev: State, seq: number, force?: Item, seed = 73) {
  let x = (seq + seed) | 0
  function random() {
    x = (x + 0x6d2b79f5) | 0
    let t = Math.imul(x ^ (x >>> 15), 1 | x)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const s = structuredClone(next(prev)),
    over = Math.floor(s.legal / 6) + 1,
    ball = (s.legal % 6) + 1
  const p = random()
  let result: Item =
    force ??
    (p < 0.29
      ? '0'
      : p < 0.625
        ? '1'
        : p < 0.755
          ? '2'
          : p < 0.771
            ? '3'
            : p < 0.887
              ? '4'
              : p < 0.938
                ? '6'
                : p < 0.976
                  ? 'W'
                  : p < 0.994
                    ? 'Wd'
                    : 'Nb')
  if (s.free && result === 'W') result = '0'
  const legal = !['Wd', 'Nb'].includes(result),
    runs = legal ? Number(result) || 0 : 1
  const batter = s.bat[s.striker],
    bowler = s.bowl[(over - 1) % 5]
  if (!s.started) s.overRuns = 0
  s.runs += runs
  s.overRuns += runs
  s.stand += runs
  bowler.runs += runs
  if (result !== 'Wd') batter.balls++
  if (legal) {
    s.legal++
    s.standBalls++
    bowler.balls++
    s.free = false
    batter.runs += runs
    if (result === '4') batter.fours++
    if (result === '6') batter.sixes++
    if (result === 'W') {
      batter.out = bowler.name
      bowler.wickets++
      s.wickets++
      s.stand = 0
      s.standBalls = 0
      if (s.wickets < 10) s.striker = s.wickets + 1
    }
    if (runs % 2) [s.striker, s.other] = [s.other, s.striker]
  } else {
    if (result === 'Nb') s.free = true
    s.extras++
    bowler.extras++
  }
  const complete = legal && ball === 6
  if (complete) [s.striker, s.other] = [s.other, s.striker]
  s.started = !complete
  s.done = s.legal === 120 || s.wickets === 10 || (!!s.target && s.runs >= s.target)
  const angle = (random() - 0.5) * 5.6,
    distance =
      !legal || result === 'W'
        ? 0
        : runs >= 4
          ? 65 + random() * 7
          : runs
            ? 19 + random() * 36
            : 3 + random() * 9
  return {
    type: 'ball' as const,
    matchId: 'demo',
    seq,
    cycle: s.cycle,
    innings: s.innings,
    over,
    ball,
    result,
    runs,
    legal,
    complete,
    batter: batter.name,
    bowler: bowler.name,
    shot: { angle, distance },
    state: s,
    ts: Date.now(),
  }
}
export type Ball = ReturnType<typeof deliver> & {
  commentary?: string
  source?: string
  recap?: string[]
}
export function line(b: Ball) {
  const what: Record<Item, string> = {
    '0': 'Dot ball. No run taken.',
    '1': 'A single rotates the strike.',
    '2': 'Two runs between the wickets.',
    '3': 'Three runs for the pair.',
    '4': 'Four! Away to the boundary.',
    '6': 'Six! Clears the rope.',
    W: 'Bowled! The stumps go down.',
    Wd: 'Wide. One extra, ball to be rebowled.',
    Nb: 'No-ball. Free hit coming up.',
  }
  return b.bowler + ' to ' + b.batter + '. ' + what[b.result]
}
export function status(s: State) {
  if (!s.target) return s.done ? 'Falcons need ' + (s.runs + 1) + ' to win' : 'Wolves batting first'
  if (s.runs >= s.target) return 'Falcons win by ' + (10 - s.wickets) + ' wickets'
  if (s.done)
    return s.target === s.runs + 1 ? 'Match tied' : 'Wolves win by ' + (s.target - 1 - s.runs) + ' runs'
  return 'Falcons need ' + (s.target - s.runs) + ' from ' + (120 - s.legal) + ' balls'
}
