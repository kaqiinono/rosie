'use client'

import { OrbitControls } from '@react-three/drei'
import { Canvas, useThree, type RootState } from '@react-three/fiber'
import dynamic from 'next/dynamic'
import { Component, useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react'
import { MathUtils, PerspectiveCamera, Vector2, type Vector3 } from 'three'
import { ArrowDownToLine, Check, RotateCw, Star, StickerCard, Undo2 } from '@rosie/ui'
import { Badge, Button, IconButton, SegmentedControl, Slider } from '@rosie/ui/themes'
import { babyTones, defaultDesign, detail, postures, proportions, skyTones, type DragonDesign, type Posture } from './dragonDesign'
import { expressions, type Expression } from './dragonExpressions'
import { Polished, StudioReflectors } from './DragonFinish'
import { IdlePreview } from './DragonIdle'
import { FigurineStudio } from './FigurineStudio'
import SkyDragon from './SkyDragon'
import SkyDragonV2 from './SkyDragonV2'

const CloudIslandPreview = dynamic(() => import('./CloudIslandPreview'), {
  ssr: false,
  loading: () => <p role="status" className="py-24 text-center">小龙正在飞往云朵练习岛…</p>,
})

const versions = {
  skyPolished: 'V2.4.7 天空龙', wishPolished: 'V1.5 星愿龙',
  skyExpressive: 'V2.4.6 天空龙', wishExpressive: 'V1.4 星愿龙',
  skySoft: 'V2.4.5 天空龙', wishSoft: 'V1.3 星愿龙',
  wishBelly: 'V1.2 星愿龙', skyBelly: 'V2.4.4 天空龙',
  original: 'V1 原版', refined: 'V1 精修', wish: 'V1.1 星愿龙', baby: 'V2.1 新造型',
  toy: 'V2.2 手办', smile: 'V2.3 神态', sculpt: 'V2.4 立体', wings: 'V2.4.1 柔翼',
  profile: 'V2.4.2 圆吻', joy: 'V2.4.3 微笑',
}
const initialFullness = { wishBelly: 118, skyBelly: 112 }
const fullnessLabel = '肚肚饱满度'
type Version = keyof typeof versions
// Expression and mouth revisions share the previous sculpt, posture and camera.
function faceVersion(v: Version) {
  if (v === 'skyExpressive' || v === 'skyPolished') return 'skySoft'
  if (v === 'wishExpressive' || v === 'wishPolished') return 'wishSoft'
  return v
}
function bodyVersion(version: Version) {
  const face = faceVersion(version)
  return face === 'skySoft' ? 'skyBelly' : face === 'wishSoft' ? 'wishBelly' : face
}
const isVersion = (value: string): value is Version => Object.prototype.hasOwnProperty.call(versions, value)
const isFigurine = (version: Version) => version !== 'original' && version !== 'refined' && version !== 'baby'

const views = [
  { label: '初见', yaw: 24, pitch: 12 },
  { label: '正面', yaw: 0, pitch: 4 },
  { label: '侧面', yaw: 90, pitch: 6 },
  { label: '背面', yaw: 180, pitch: 10 },
  { label: '俯视', yaw: 0, pitch: 86 },
]
const initialLight = -38
const readyView = { label: '侧前方', yaw: 50, pitch: 9 }
const postureSuffix = { sit: '', stand: '-Standing', biped: '-Biped', ready: '-Ready' }
const fov = 26
type Orbit = ComponentRef<typeof OrbitControls>
type Pose = typeof views[number]

function StudioCamera({ orbit, pose, onDrag, wingSize, upright, saved }: {
  orbit: RefObject<Orbit | null>; pose: Pose | null; onDrag: () => void; wingSize: number; upright: boolean
  saved: RefObject<{ position: Vector3; target: Vector3 } | null>
}) {
  const camera = useThree(state => state.camera)
  const { width, height } = useThree(state => state.size)
  const span = 4.32 + Math.max(0, wingSize - 100) * 0.035
  const distance = Math.max(upright ? 5.12 : 4.87, span * height / width) / (2 * Math.tan(MathUtils.degToRad(fov / 2)))
  useLayoutEffect(() => {
    const controls = orbit.current
    if (!controls) return
    if (saved.current) {
      camera.position.copy(saved.current.position)
      controls.target.copy(saved.current.target)
      saved.current = null
      controls.update()
      return
    }
    if (!pose) return
    controls.target.set(0, upright ? 1.46 : 1.14, 0)
    camera.position.setFromSphericalCoords(distance, MathUtils.degToRad(90 - pose.pitch), MathUtils.degToRad(pose.yaw))
      .add(controls.target)
    controls.update()
  }, [camera, distance, orbit, pose, upright, saved])

  return (
    <OrbitControls ref={orbit} enablePan={false} enableDamping={false} onStart={onDrag}
      minPolarAngle={0.04} maxPolarAngle={Math.PI / 2} minDistance={distance * 0.52}
      maxDistance={distance * 1.6} rotateSpeed={0.65} />
  )
}

// A turned porcelain stand. Its upper face is y=0, the contact plane for the feet.
const rim = [
  [0, -0.277], [1.72, -0.277], [1.787, -0.268], [1.83, -0.24],
  [1.85, -0.196], [1.85, -0.113], [1.843, -0.08], [1.8, -0.065], [0, -0.065],
].map(([x, y]) => new Vector2(x, y))
const plate = [
  [0, -0.086], [1.785, -0.086], [1.811, -0.062], [1.805, -0.035], [1.781, -0.012],
  [1.735, 0], [0, 0],
].map(([x, y]) => new Vector2(x, y))

function Stand({ thin }: { thin: boolean }) {
  if (thin) return (
    <mesh receiveShadow scale={[1.145, 1.32, 1.145]}>
      <latheGeometry args={[plate, 112]} />
      <meshStandardMaterial color="#E0E6FF" roughness={0.89} />
    </mesh>
  )
  return (
    <group>
      <mesh receiveShadow>
        <latheGeometry args={[rim, 112]} />
        <meshStandardMaterial color="#60ABC9" roughness={0.78} />
      </mesh>
      <mesh receiveShadow>
        <latheGeometry args={[plate, 112]} />
        <meshStandardMaterial color="#FFFAED" roughness={0.88} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-y={-0.178}>
        <torusGeometry args={[1.85, 0.017, 10, 112]} />
        <meshStandardMaterial color={detail.gold} />
      </mesh>
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[1.64, 0.009, 8, 112]} />
        <meshStandardMaterial color="#F3CC82" />
      </mesh>
    </group>
  )
}

function Lighting({ angle, version, polished }: { angle: number; version: Version; polished: boolean }) {
  const a = MathUtils.degToRad(angle)
  const studio = version !== 'original'
  const toy = isFigurine(version)
  return (
    <>
      {studio && <StudioReflectors toy={toy} polished={polished} />}
      <hemisphereLight args={['#FFFDF9', '#FFE3D4', polished ? 0.76 : toy ? 0.84 : studio ? 0.99 : 1.64]} />
      <directionalLight position={[5 * Math.sin(a), 6, 5 * Math.cos(a)]} color="#FFF8EB" intensity={toy ? 1.62 : studio ? 1.84 : 2.15}
        shadow-radius={toy ? 5 : 1} shadow-intensity={polished ? 0.8 : toy ? 0.72 : 1}
        castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024}
        shadow-camera-left={-2.7} shadow-camera-right={2.7} shadow-camera-top={3.8}
        shadow-camera-bottom={-2.3} shadow-camera-near={0.2} shadow-camera-far={14}
        shadow-bias={-0.00022} shadow-normalBias={polished ? 0.007 : 0.012} />
      <directionalLight position={[3, 4, -4]} color="#C6E8FF" intensity={polished ? 1.68 : toy ? 1.55 : studio ? 2.05 : 1.7} />
      {studio && <directionalLight position={polished ? [-3.5, 2, -5.5] : [-4, 1, -5]} color={toy ? '#FFD7B4' : '#FFDDD9'}
        intensity={polished ? 2.25 : toy ? 1.95 : 0.92} />}
    </>
  )
}

class CanvasBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="grid h-full place-content-center justify-items-center gap-3 px-4 text-center">
        <p>无法打开 3D 展台，请使用支持 WebGL 2 的浏览器。</p>
        <Button onClick={() => this.setState({ failed: false })}>重新加载</Button>
      </div>
    )
  }
}

function Dial({ label, value, min, max, onChange, unit = '%' }: {
  label: string; value: number; min: number; max: number; onChange: (value: number) => void; unit?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const thumb = ref.current?.querySelector('[role="slider"]')
    thumb?.setAttribute('aria-label', label)
    thumb?.setAttribute('aria-valuetext', value + unit)
  }, [label, value, unit])
  return (
    <div>
      <div className="flex items-center justify-between text-sm font-bold">
        <span>{label}</span>
        <span className="tabular-nums text-sky-800">{value}{unit}</span>
      </div>
      <div className="flex h-8 items-center">
        <Slider ref={ref} size="3" color={unit === '%' ? 'cyan' : 'amber'} value={[value]} min={min} max={max}
          onValueChange={([next]) => onChange(next)} />
      </div>
    </div>
  )
}

export default function DragonStudio() {
  const orbit = useRef<Orbit>(null)
  const savedView = useRef<{ position: Vector3; target: Vector3 } | null>(null)
  const [island, setIsland] = useState(false)
  const studio = useRef<RootState | null>(null)
  const capture = useRef<AbortController | null>(null)
  const [percent, setPercent] = useState<number | null>(null)
  const [exportError, setExportError] = useState('')
  useEffect(() => () => capture.current?.abort(), [])
  const [version, setVersion] = useState<Version>('skyPolished')
  const polished = version === 'skyPolished' || version === 'wishPolished'
  const [animated, setAnimated] = useState(true)
  const [expression, setExpression] = useState<Expression>('gentle')
  const [cheer, setCheer] = useState(0)
  const face = faceVersion(version)
  const enhanced = face !== version
  const canAnimate = face === 'skySoft' || face === 'wishSoft'
  const activeExpression = enhanced && animated ? expression : undefined
  const [bellies, setBellies] = useState(initialFullness)
  const body = bodyVersion(version)
  const bellyKey = body === 'wishBelly' || body === 'skyBelly' ? body : null
  // Both current dragons share the pose and camera for direct comparison.
  const [activePosture, setActivePosture] = useState<Posture | 'walk'>('ready')
  const posture = !bellyKey ? 'sit' : activePosture === 'walk' ? 'stand' : activePosture
  const walking = polished && animated && activePosture === 'walk'
  const postureLabel = walking ? '四足行走' : postures[posture]
  // Use one binding for both endpoints. All other poses keep their own sculpt.
  const stance = polished && animated && (posture === 'stand' || posture === 'ready') ? posture : null
  const rigPosture = stance ? 'stand' : posture
  const fullness = bellyKey ? bellies[bellyKey] : 100
  const model = body === 'wishBelly' ? 'wish' : body === 'skyBelly' ? 'joy' : body
  const [pose, setPose] = useState<Pose | null>(readyView)
  // All V1 versions share the same palette and proportion controls.
  const [classic, setClassic] = useState<DragonDesign>(defaultDesign)
  const [baby, setBaby] = useState<DragonDesign>(defaultDesign)
  const toy = isFigurine(model)
  const isBaby = model !== 'original' && model !== 'refined' && model !== 'wish'
  const dragonName = model === 'wish' ? '星愿龙' : body === 'skyBelly' ? '天空龙' : '天空蓝幼龙'
  const design = isBaby ? baby : classic
  const setDesign = isBaby ? setBaby : setClassic
  const tones = isBaby ? babyTones : skyTones
  const [light, setLight] = useState(initialLight)
  const [copyResult, setCopyResult] = useState<'idle' | 'copied' | 'manual'>('idle')
  const tone = tones[design.tone]
  const summary = [versions[version], tone.name + ' ' + tone.body, ...proportions.map(p => p.label + ' ' + design[p.key] + '%'),
    ...(bellyKey ? [postureLabel, fullnessLabel + ' ' + fullness + '%'] : []),
    ...(enhanced ? [activeExpression ? expressions[activeExpression] : '静态原稿'] : []),
    '主光方向 ' + light + '°'].join(' · ')

  function choosePosture(value: string) {
    if (value !== 'sit' && value !== 'stand' && value !== 'biped' && value !== 'ready' && value !== 'walk') return
    setActivePosture(value)
    if (!stance || (value !== 'stand' && value !== 'ready' && value !== 'walk')) {
      if (value === 'ready') setPose({ ...readyView })
      else if (posture === 'ready' || !pose) setPose(views[1])
    }
    setCopyResult('idle')
  }

  function zoom(factor: number) {
    const controls = orbit.current
    if (!controls) return
    const { position } = controls.object
    position.sub(controls.target).multiplyScalar(factor).add(controls.target)
    controls.update()
    setPose(null)
  }

  function reset() {
    setAnimated(enhanced)
    if (enhanced) setExpression('gentle')
    setPose({ ...views[isBaby ? 1 : 0] })
    setLight(initialLight)
    setDesign(defaultDesign)
    if (bellyKey) {
      setActivePosture('sit')
      setBellies(prev => ({ ...prev, [bellyKey]: initialFullness[bellyKey] }))
    }
    setCopyResult('idle')
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(summary)
      setCopyResult('copied')
    } catch {
      setCopyResult('manual')
    }
  }

  async function exportToy() {
    const state = studio.current?.get()
    if (capture.current || !state || !(state.camera instanceof PerspectiveCamera)) return
    const controller = new AbortController()
    capture.current = controller
    setExportError('')
    setPercent(0)
    try {
      const { figurinePng } = await import('./figurinePng')
      const file = await figurinePng(state.gl, state.scene, state.camera, controller.signal, setPercent)
      if (controller.signal.aborted) return
      const url = URL.createObjectURL(file)
      const link = document.createElement('a')
      const suffix = version === 'toy' ? '' : '-' + versions[version].split(' ')[0]
      const name = model === 'wish' ? 'Wish' : 'Sky'
      const expressionSuffix = activeExpression ? '-' + activeExpression : ''
      link.download = `Rosie-${name}-Dragon${suffix}${walking ? '-Walking' : postureSuffix[posture]}${expressionSuffix}-8K.png`
      link.href = url
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (error) {
      if (!controller.signal.aborted) {
        setExportError(error instanceof Error && error.message.startsWith('当前设备')
          ? error.message : '导出未完成，请刷新后重试。')
      }
    } finally {
      capture.current = null
      if (!controller.signal.aborted) setPercent(null)
    }
  }

  if (island) return (
    <StickerCard as="section" size="none" className="overflow-hidden" aria-label="云朵练习岛">
      <div className="flex items-center gap-3 p-2 sm:px-4">
        <Button type="button" variant="soft" color="blue" onClick={() => setIsland(false)}>
          <Undo2 size={16} />返回展台
        </Button>
        <h2 className="font-black text-sky-900">云朵练习岛</h2>
      </div>
      <CanvasBoundary>
        <CloudIslandPreview initialFamily={isBaby ? 'sky' : 'wish'} sky={baby} wish={classic}
          skyFullness={bellies.skyBelly} wishFullness={bellies.wishBelly} />
      </CanvasBoundary>
    </StickerCard>
  )

  return (
    <div inert={percent !== null} aria-busy={percent !== null}
      className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_16rem] lg:grid-cols-[minmax(0,1fr)_19rem]">
      <StickerCard as="section" aria-label={dragonName + '立体展台'} size="none"
        className="sticky top-[4.25rem] z-10 min-w-0 overflow-hidden [@media(max-height:480px)]:static">
        <div className="flex items-center gap-2 px-2">
          <Button type="button" size="2" color="blue" className="shrink-0" onClick={() => {
            const controls = orbit.current
            if (controls) savedView.current = { position: controls.object.position.clone(), target: controls.target.clone() }
            studio.current = null
            setIsland(true)
          }}>
            <Star size={16} fill="#FFD675" />云朵练习岛
          </Button>
          <div className="flex min-w-0 overflow-x-auto py-2">
          <SegmentedControl.Root aria-label="模型版本" className="mx-auto shrink-0" size={{ initial: '1', lg: '2' }} value={version}
            onValueChange={value => {
              if (isVersion(value)) {
                const nextBody = bodyVersion(value)
                const nextHasPoses = nextBody === 'skyBelly' || nextBody === 'wishBelly'
                if (nextHasPoses !== Boolean(bellyKey)) {
                  if (activePosture === 'ready') setPose(nextHasPoses ? { ...readyView } : views[1])
                  else if (activePosture === 'biped' && !pose) setPose(views[1])
                }
                if (walking && value !== 'skyPolished' && value !== 'wishPolished') setActivePosture('stand')
                setVersion(value)
                setCopyResult('idle')
              }
            }}>
            {Object.entries(versions).map(([id, label]) => (
              <SegmentedControl.Item key={id} value={id} aria-label={label} className="max-sm:!px-1">
                <span className="sm:hidden md:inline lg:hidden">{id === 'refined' ? '精修' : label.split(' ')[0]}</span>
                <span className="hidden sm:inline md:hidden lg:inline">{label}</span>
              </SegmentedControl.Item>
            ))}
          </SegmentedControl.Root>
          </div>
        </div>
        <div className="relative h-[clamp(15rem,42svh,29rem)] bg-[#E2F5FF] md:h-[clamp(27rem,calc(100svh-13rem),46rem)]">
          <CanvasBoundary>
            <Canvas onCreated={state => { studio.current = state }}
              camera={{ fov, near: 0.1, far: 80, position: [4, 3, 9] }}
              frameloop="demand" shadows flat dpr={[1, 1.75]} gl={{ antialias: true }}
              className="touch-none cursor-grab active:cursor-grabbing"
              aria-label={dragonName + postureLabel + (activeExpression ? '，' + expressions[activeExpression] : '') + '。拖动旋转视角，双指或滚轮缩放。'}>
              <StudioCamera orbit={orbit} pose={pose} onDrag={() => setPose(null)} wingSize={design.wings}
                upright={posture === 'biped'} saved={savedView} />
              <Lighting angle={light} version={model} polished={polished} />
              <IdlePreview enabled={canAnimate && animated} capture={capture} expression={enhanced ? expression : undefined}
                stage={toy ? <FigurineStudio family={isBaby ? 'sky' : 'wish'} posture={rigPosture} polished={polished}
                  tailLength={posture === 'biped' ? design.tail : 100} /> : <Stand thin={isBaby} />}
                family={isBaby ? 'sky' : 'wish'} posture={rigPosture} stanceTarget={stance} walking={walking} cheer={cheer}>
                <Polished.Provider key={stance ? 'quadruped' : polished ? 'polished' : 'classic'} value={polished}>
                  {isBaby ? <SkyDragonV2 design={design} enhanced={enhanced} version={face === 'skySoft' ? 'softJoy' : model === 'wings' ? 'sculpt' : model}
                    fullness={fullness} posture={rigPosture} blendJoints={!!bellyKey} relaxed={model === 'wings' || model === 'profile' || model === 'joy'} />
                    : <SkyDragon design={design} enhanced={enhanced} refined={model === 'refined'} wish={model === 'wish'} softMuzzle={face === 'wishSoft'}
                      fullness={fullness} posture={rigPosture} blendJoints={!!bellyKey} />}
                </Polished.Provider>
              </IdlePreview>
            </Canvas>
          </CanvasBoundary>
          <div className={bellyKey ? 'pointer-events-none absolute left-3 top-3 hidden lg:block' : 'pointer-events-none absolute left-3 top-3'}>
            <Badge color="blue" variant="surface" size="2">{pose?.label ?? '自由视角'}</Badge>
          </div>
          {bellyKey && (
            <SegmentedControl.Root aria-label="小龙姿势" size={{ initial: '1', sm: '2' }} value={posture}
              className="!absolute right-3 top-3 !bg-white" onValueChange={choosePosture}>
              {Object.entries(postures).map(([id, label]) => (
                <SegmentedControl.Item key={id} value={id} aria-label={label}>
                  {label.slice(0, 2)}<span className="hidden sm:inline">{label.slice(2)}</span>
                </SegmentedControl.Item>
              ))}
            </SegmentedControl.Root>
          )}
          {canAnimate && (
            <div className="absolute bottom-3 left-3 flex items-center gap-2">
              <SegmentedControl.Root aria-label="小龙预览模式" size={{ initial: '1', sm: '2' }}
                className="!bg-white" value={animated ? 'idle' : 'still'}
                onValueChange={value => {
                  if (walking) setActivePosture('stand')
                  setAnimated(value === 'idle')
                  setCopyResult('idle')
                }}>
                <SegmentedControl.Item value="still">静态原稿</SegmentedControl.Item>
                <SegmentedControl.Item value="idle">动态预览</SegmentedControl.Item>
              </SegmentedControl.Root>
              {polished && animated && (
                <Button type="button" size={{ initial: '2', sm: '3' }} color={walking ? 'orange' : 'blue'}
                  onClick={() => choosePosture(walking ? 'stand' : 'walk')}>
                  {walking ? '停下' : '行走'}
                </Button>
              )}
            </div>
          )}
          <div className="absolute right-3 bottom-3 flex flex-col gap-2">
            <IconButton type="button" color="blue" variant="surface" size="3" aria-label="放大" onClick={() => zoom(0.86)}>
              <span className="text-2xl">+</span>
            </IconButton>
            <IconButton type="button" color="blue" variant="surface" size="3" aria-label="缩小" onClick={() => zoom(1 / 0.86)}>
              <span className="text-2xl">−</span>
            </IconButton>
          </div>
        </div>
        <div className="grid grid-cols-5 gap-1 p-2 sm:gap-2 sm:p-3" role="group" aria-label="查看角度">
          {views.map(view => (
            <Button key={view.label} type="button" size="3" color="blue" className="!px-1"
              aria-pressed={pose?.label === view.label} variant={pose?.label === view.label ? 'solid' : 'soft'}
              onClick={() => setPose({ ...view })}>{view.label}</Button>
          ))}
        </div>
      </StickerCard>

      <StickerCard as="aside" aria-label="造型设置" className="grid min-w-0 gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-black">{dragonName}</h2>
          <Button variant="ghost" color="gray" onClick={reset}><RotateCw size={15} />重置</Button>
        </div>
        {activeExpression && (
          <div className="grid gap-2">
            <h3 className="text-sm font-bold">小龙表情</h3>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="小龙表情">
              {(Object.keys(expressions) as Expression[]).map(id => (
                <Button key={id} type="button" size="3" color="blue" aria-pressed={id === activeExpression}
                  variant={id === activeExpression ? 'solid' : 'soft'}
                  onClick={() => { setExpression(id); setCopyResult('idle') }}>
                  {expressions[id]}
                </Button>
              ))}
            </div>
          </div>
        )}
        {canAnimate && animated && (
          <div className="grid gap-2">
            <p className="text-sm leading-6">点点脑袋、肚肚、翅膀或尾巴。按住头顶再轻轻滑动，摸摸小龙。</p>
            <Button type="button" size="3" variant="soft" color="blue" onClick={() => setCheer(n => n + 1)}>
              预览任务欢呼
            </Button>
          </div>
        )}
        <div>
          <div className="mb-2 flex items-center justify-between text-sm font-bold">
            <span>{tone.name}</span>
            <span className="font-mono text-sky-800">{tone.body}</span>
          </div>
          <div role="group" aria-label="幼龙配色" className="flex justify-between gap-2">
            {tones.map((item, i) => (
              <IconButton key={item.name} title={item.name} aria-label={item.name} aria-pressed={i === design.tone}
                size="3" variant="soft" color="blue" style={{ backgroundColor: item.body, color: detail.ink }}
                onClick={() => { setDesign({ ...design, tone: i }); setCopyResult('idle') }}>
                {design.tone === i && <Check size={22} strokeWidth={3} />}
              </IconButton>
            ))}
          </div>
        </div>
        <div className="grid gap-2 border-t-2 border-kid-line pt-4">
          {bellyKey && (
            <Dial label={fullnessLabel} min={80} max={140} value={fullness}
              onChange={value => {
                setBellies(prev => ({ ...prev, [bellyKey]: value }))
                setCopyResult('idle')
              }} />
          )}
          {proportions.map(p => (
            <Dial key={p.key} label={p.label} min={p.min} max={p.max} value={design[p.key]}
              onChange={value => { setDesign({ ...design, [p.key]: value }); setCopyResult('idle') }} />
          ))}
        </div>
        <div className="border-t-2 border-kid-line pt-3">
          <Dial label="主光方向" value={light} min={-85} max={85} unit="°"
            onChange={value => { setLight(value); setCopyResult('idle') }} />
        </div>
        <Button size="3" color="blue" onClick={copy}>
          {copyResult === 'copied' ? <><Check size={17} />已复制参数</> : '复制造型参数'}
        </Button>
        {toy && (
          <Button size="3" variant="soft" color="blue" onClick={exportToy} disabled={percent !== null}>
            <ArrowDownToLine size={17} />
            {percent === null ? '导出 8K PNG · 16∶9' : '正在导出 ' + percent + '%'}
          </Button>
        )}
        {toy && exportError && <p className="text-sm text-red-800" role="alert">{exportError}</p>}
        <p className="text-text-secondary text-sm leading-5" role="status">
          {copyResult === 'manual' ? <span className="select-all">{summary}</span> : '拖动转一转，双指捏合或滚轮缩放。刷新会恢复初始造型。'}
        </p>
      </StickerCard>
    </div>
  )
}
