import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, PerformanceMonitor } from '@react-three/drei'
import * as T from 'three'
import { useRef, useMemo, useEffect } from 'react'
import type { Ball } from './cricket'

function texture(w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}
const rand = Math.random
function panorama() {
  return texture(4096, 1024, (c) => {
    const sky = c.createLinearGradient(0, 0, 0, 800)
    ;['#060d23', '#142553', '#414988', '#b76684', '#ffb680'].forEach((col, i) =>
      sky.addColorStop([0, 0.53, 0.74, 0.91, 1][i], col),
    )
    c.fillStyle = sky
    c.fillRect(0, 0, 4096, 1024)
    for (let i = 0; i < 260; i++) {
      const x = rand() * 4096,
        y = 420 + rand() * 330,
        w = rand() * 350
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1)
      g.addColorStop(0, '#11193955')
      g.addColorStop(1, '#22204100')
      c.save()
      c.translate(x, y)
      c.scale(w, rand() * 17 + 2)
      c.fillStyle = g
      c.fillRect(-1, -1, 2, 2)
      c.restore()
    }
    for (let i = 0; i < 900; i++) {
      c.fillStyle = '#fff9'
      c.fillRect(4096 * rand(), 680 * rand(), 1.3, 1.3)
    }
    for (let x = 0; x < 4096; x += 16) {
      let y = 700 + rand() * 75
      c.fillStyle = '#1a203b'
      c.fillRect(x, y, 18, 150)
      for (let j = 0; j < 10; j++) {
        c.fillStyle = '#ffd29299'
        c.fillRect(x + rand() * 14, y + rand() * 70, 2, 3)
      }
    }
  })
}
function crowd() {
  const m = texture(4096, 512, (c) => {
    c.fillStyle = '#151b31'
    c.fillRect(0, 0, 4096, 512)
    for (let y = 25; y < 500; y += 9)
      for (let x = 0; x < 4096; x += 6) {
        if (x % 256 < 14 || x % 256 > 244) {
          c.fillStyle = '#77798c'
          c.fillRect(x, y, 6, 6)
          continue
        }
        c.fillStyle = [
          '#98cbee',
          '#ffffff',
          '#e8693d',
          '#44527a',
          '#073453',
          '#f8c477',
          '#4151a1',
          '#87bdb3',
          '#231f3e',
        ][Math.floor(rand() * 9)]
        c.globalAlpha = 0.22 + rand() * 0.74
        c.fillRect(x + rand() * 2, y, 4, 6)
        c.fillStyle = '#ffcea8'
        c.fillRect(x + 1, y - 3, 3, 3)
      }
    c.globalAlpha = 1
    for (const y of [0, 176, 330, 475]) {
      c.fillStyle = '#0a1120'
      c.fillRect(0, y, 4096, 39)
      c.fillStyle = '#e3e8ff'
      c.fillRect(0, y, 4096, 3)
      c.fillStyle = y === 475 ? '#047567' : '#2645b0'
      c.fillRect(0, y + 6, 4096, 23)
      for (let x = 0; x < 4096; x += 128) {
        c.font = 'italic 900 18px Arial'
        c.fillStyle = 'white'
        c.fillText(x % 256 ? 'KRIKBUZZ' : 'LIVE  •  T20', x + 8, y + 24)
      }
    }
    for (let i = 0; i < 180; i++) {
      c.fillStyle = '#fff'
      c.shadowBlur = 9
      c.shadowColor = 'white'
      c.fillRect(rand() * 4096, rand() * 420, 3, 4)
    }
  })
  m.wrapS = T.RepeatWrapping
  m.repeat.x = 4
  return m
}
function grass() {
  return texture(2048, 2048, (c) => {
    c.fillStyle = '#398246'
    c.fillRect(0, 0, 2048, 2048)
    for (let r = 1000; r > 0; r -= 71) {
      c.fillStyle = r % 2 ? '#448d49' : '#539c50'
      c.beginPath()
      c.arc(1024, 1024, r, 0, 7)
      c.fill()
    }
    for (let i = 0; i < 70000; i++) {
      c.fillStyle = rand() > 0.5 ? '#14491d25' : '#dcff9825'
      c.fillRect(rand() * 2048, rand() * 2048, 2, 3)
    }
    c.strokeStyle = '#f4f8ed'
    c.lineWidth = 1.7
    c.setLineDash([6, 5])
    c.beginPath()
    c.ellipse(1024, 1024, 385, 470, 0, 0, 7)
    c.stroke()
    c.setLineDash([])
    c.lineWidth = 4
    c.beginPath()
    c.arc(1024, 1024, 944, 0, 7)
    c.stroke()
  })
}
function glow() {
  return texture(256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 0, 128, 128, 128)
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.19, '#ddedffcd')
    g.addColorStop(0.43, '#a1cbff55')
    g.addColorStop(1, '#658aff00')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)
  })
}
function Block({ p, d, color }: { p: number[]; d: number[]; color: string }) {
  return (
    <mesh position={p as [number, number, number]}>
      <boxGeometry args={d as [number, number, number]} />
      <meshStandardMaterial color={color} />
    </mesh>
  )
}
function Ground() {
  const [sky, stands, turf, light] = useMemo(() => [panorama(), crowd(), grass(), glow()], [])
  useEffect(() => () => [sky, stands, turf, light].forEach((t) => t.dispose()), [])
  return (
    <>
      <mesh position-y={32}>
        <cylinderGeometry args={[97, 97, 90, 96, 1, true]} />
        <meshBasicMaterial side={T.BackSide} map={sky} />
      </mesh>
      <mesh position-y={5.3}>
        <cylinderGeometry args={[80, 69, 10.6, 96, 1, true]} />
        <meshBasicMaterial side={T.BackSide} map={stands} />
      </mesh>
      {[3.7, 7, 10.6].map((y, i) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
          <torusGeometry args={[68.9 + y, 0.16, 5, 112]} />
          <meshBasicMaterial color={i === 2 ? '#edeaff' : '#91abff'} />
        </mesh>
      ))}
      {Array.from({ length: 12 }, (_, i) => (
        <group key={i} rotation-y={((i + 0.5) * Math.PI) / 6}>
          <Block p={[0, 9, -81]} d={[0.59, 18, 0.59]} color="#485379" />
          <Block p={[0, 17, -81]} d={[10, 4, 0.7]} color="#24365a" />
          {[0, 1, 2].map((j) => (
            <mesh key={j} position={[0, 15.85 + j * 1.17, -80.5]}>
              <planeGeometry args={[9.6, 0.95]} />
              <meshBasicMaterial color="white" />
            </mesh>
          ))}
          {[-3, 0, 3].map((x) => (
            <sprite key={x} position={[x, 17, -80]} scale={[22, 20, 1]}>
              <spriteMaterial
                map={light}
                opacity={0.44}
                transparent
                blending={T.AdditiveBlending}
                depthWrite={false}
              />
            </sprite>
          ))}
        </group>
      ))}
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[142, 142]} />
        <meshBasicMaterial map={turf} />
      </mesh>
      <Block p={[0, 0.005, 0]} d={[3.35, 0.03, 22]} color="#c6a065" />
      <Block p={[0, 0.025, 0]} d={[2.7, 0.01, 21.9]} color="#d0af78" />
      {[-1, 1].map((i) => (
        <group key={i} rotation-y={i === 1 ? 0 : Math.PI}>
          {[8.84, 10.06].map((z) => (
            <Block key={z} p={[0, 0.04, z]} d={[3.32, 0.018, 0.065]} color="white" />
          ))}
          {[-1.17, 1.17].map((x) => (
            <Block key={x} p={[x, 0.04, 9.88]} d={[0.055, 0.02, 2.08]} color="white" />
          ))}
          {[-0.112, 0, 0.112].map((x) => (
            <Block key={x} p={[x, 0.4, 10.06]} d={[0.046, 0.76, 0.05]} color="#f4f5ff" />
          ))}
          <Block p={[0, 0.8, 10.06]} d={[0.29, 0.035, 0.05]} color="#ffba47" />
        </group>
      ))}
    </>
  )
}
function Player({ x, z, role, team }: { x: number; z: number; role: string; team: number }) {
  const bat = role === 'bat' || role === 'runner',
    ump = role === 'ump'
  const kit = ump ? '#ed2759' : team === 1 ? '#00caca' : '#ff9e18',
    dark = ump ? '#141826' : team === 1 ? '#093457' : '#452159'
  const ref = useRef<T.Group>(null!),
    arm = useRef<T.Group>(null!),
    leg = useRef<T.Group>(null!)
  useFrame(() => {
    const t = ref.current.parent!.userData.t
    if (role === 'bowl') {
      ref.current.position.z =
        z + Math.max(0, 1 - t / 0.42) * 5 - Math.min(1, Math.max(0, t - 0.42) * 4) * 1.5
      arm.current.rotation.x = t < 0.68 ? -Math.PI * Math.min(2, Math.max(0, (t - 0.18) * 4)) : 0
      leg.current.rotation.x = t < 0.53 ? Math.sin(t * 32) * 0.65 : 0
    }
    if (role === 'bat')
      arm.current.rotation.x =
        0.35 - 2.3 * Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.76) / 0.65)))
  })
  return (
    <group ref={ref} position={[x, 0.04, z]} rotation-y={z < 0 ? 0 : Math.PI}>
      <mesh rotation-x={-Math.PI / 2} position={[0.22, 0.012, 0.15]} scale={[0.46, 0.8, 1]}>
        <circleGeometry args={[1, 12]} />
        <meshBasicMaterial color="#071522" transparent opacity={0.29} />
      </mesh>
      <mesh position-y={1.14}>
        <cylinderGeometry args={[0.259, 0.19, 0.68, 8]} />
        <meshStandardMaterial color={kit} />
      </mesh>
      <Block p={[0, 1.12, -0.22]} d={[0.16, 0.18, 0.02]} color="white" />
      <mesh position-y={1.66}>
        <sphereGeometry args={[0.189, 10, 8]} />
        <meshStandardMaterial color="#aa6841" />
      </mesh>
      <mesh position-y={1.72}>
        <sphereGeometry args={[0.21, 12, 8, 0, 6.29, 0, 1.65]} />
        <meshStandardMaterial color={dark} />
      </mesh>
      <Block p={[0, 1.71, 0.085]} d={[0.39, 0.042, 0.42]} color={dark} />
      {[-1, 1].map((i) => (
        <group key={i}>
          <group ref={i === 1 ? leg : undefined} position={[i * 0.125, 0.89, 0]} rotation-z={i * 0.11}>
            <Block p={[0, -0.42, 0]} d={[0.195, 0.84, 0.21]} color={dark} />
            {bat && <Block p={[0, -0.58, 0.107]} d={[0.18, 0.44, 0.065]} color="white" />}
            <Block p={[0, -0.82, 0.055]} d={[0.19, 0.13, 0.34]} color="white" />
          </group>
          <group ref={i === 1 ? arm : undefined} position={[i * 0.26, 1.4, 0]} rotation-z={i * 0.18}>
            <Block p={[0, -0.18, 0]} d={[0.16, 0.37, 0.18]} color={kit} />
            <Block p={[0, -0.51, 0]} d={[0.136, 0.36, 0.15]} color={bat ? 'white' : '#a06541'} />
            {i === 1 && bat && <Block p={[0, -1, 0.1]} d={[0.159, 0.78, 0.082]} color="#ffe2aa" />}
          </group>
        </group>
      ))}
    </group>
  )
}
function Action({ b, reduced, replay }: { b: Ball; reduced: boolean; replay: number }) {
  const g = useRef<T.Group>(null!),
    ball = useRef<T.Mesh>(null!),
    start = useRef(-1)
  useEffect(() => {
    start.current = -1
  }, [b.seq, replay])
  useFrame(({ clock }) => {
    if (start.current < 0) start.current = clock.elapsedTime
    const t = reduced ? 1.6 : Math.min(2.4, clock.elapsedTime - start.current)
    g.current.userData.t = t
    const q = Math.max(0, (t - 0.42) / 0.48),
      u = Math.min(1, (t - 0.9) / 1.26)
    if (q <= 1) ball.current.position.set(0.55 * (1 - q), 0.15 + Math.abs(q - 0.74) * 2.65, 9 - q * 18)
    else
      ball.current.position.set(
        Math.sin(b.shot.angle) * b.shot.distance * u,
        0.15 + Math.sin(Math.PI * u) * (b.result === '6' ? 14 : 1.4),
        -9 + Math.cos(b.shot.angle) * b.shot.distance * u,
      )
    ball.current.visible = q > 0
  }, -1)
  const team = b.innings
  return (
    <group ref={g}>
      <Player role="bat" team={team} x={0} z={-9.35} />
      <Player role="runner" team={team} x={-1.95} z={8.9} />
      <Player role="bowl" team={3 - team} x={0.85} z={9.55} />
      <Player role="ump" team={0} x={0} z={12.6} />
      {[
        [0, -14],
        [-7, -16],
        [11, -24],
        [-21, -12],
        [24, 2],
        [-18, 6],
        [35, -32],
        [15, 22],
        [-26, 25],
        [-46, -20],
      ].map(([x, z], i) => (
        <Player key={i} role="field" team={3 - team} x={x} z={z} />
      ))}
      <mesh ref={ball}>
        <sphereGeometry args={[0.135, 10, 8]} />
        <meshBasicMaterial color="#fff" />
      </mesh>
    </group>
  )
}
function Adaptive() {
  const set = useThree((s) => s.setDpr)
  return <PerformanceMonitor onDecline={() => set(0.8)} flipflops={1} onFallback={() => set(0.8)} />
}
function Rig({ tactical, reduced }: { tactical: boolean; reduced: boolean }) {
  const { camera, clock } = useThree(),
    controls = useRef<any>(null),
    start = useRef(-1)
  useEffect(() => {
    start.current = clock.elapsedTime
  }, [tactical])
  useFrame(() => {
    const t = reduced ? 1 : Math.min(1, (clock.elapsedTime - start.current) / 1.25)
    if (start.current < 0) return
    const f = (1 - t) ** 3
    camera.position.set(
      tactical ? 0 : 2.7 + 7 * f,
      tactical ? 76 : 7.4 + 4 * f,
      tactical ? 12 : 36 + 6 * f,
    )
    controls.current.target.set(0, tactical ? 0 : 4.35, 0)
    controls.current.update()
    if (t >= 1) start.current = -1
  })
  return (
    <OrbitControls
      ref={controls}
      enablePan={false}
      minDistance={17}
      maxDistance={83}
      maxPolarAngle={1.53}
      enableDamping={false}
    />
  )
}
export default function Stadium({
  b,
  tactical,
  onFail,
  replay,
}: {
  replay: number
  b: Ball
  tactical: boolean
  onFail: () => void
}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  return (
    <Canvas
      frameloop={reduced ? 'demand' : 'always'}
      camera={{ fov: 30, position: [3, 7.4, 36], far: 250 }}
      dpr={[0.8, innerWidth < 700 ? 1 : 1.5]}
      performance={{ min: 0.5 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => gl.domElement.addEventListener('webglcontextlost', onFail)}
    >
      <hemisphereLight args={['#fffaff', '#eee6ff', 1.8]} />
      <directionalLight position={[-10, 25, 15]} intensity={1.65} />
      <Adaptive />
      <Ground />
      <Action replay={replay} b={b} reduced={reduced} />
      <Rig tactical={tactical} reduced={reduced} />
    </Canvas>
  )
}
