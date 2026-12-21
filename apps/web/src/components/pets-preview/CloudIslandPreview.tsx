import { Canvas, useFrame } from '@react-three/fiber'
import { createRef, useCallback, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { MathUtils, Vector3, type DirectionalLight, type Group, type HemisphereLight, type Ray } from 'three'
import { Check, Pause, RotateCw, Star, Target, Undo2 } from '@rosie/ui'
import { Badge, Button, SegmentedControl } from '@rosie/ui/themes'
import { BellGarden } from './BellGarden'
import { CloudberryTray } from './CloudberryTray'
import { CloudGarden } from './CloudGarden'
import { CloudLodge } from './CloudLodge'
import { CloudMeadow } from './CloudMeadow'
import { FireflyFlight, fireflies } from './FireflyFlight'
import { EggButton, eggHint, FlowerControls, SoundButton } from './FlowerControls'
import { LodgeEgg } from './LodgeEgg'
import { useEggCare } from './useEggCare'
import { useFlowerCode } from './useFlowerCode'
import { IslandCamera, islandFov } from './IslandCamera'
import { CloudSky, IslandFootprints, StarTrail } from './IslandScenery'
import { Polished, StudioReflectors } from './DragonFinish'
import { IdlePreview } from './DragonIdle'
import type { DragonDesign, DragonFamily } from './dragonDesign'
import type { StanceFrame } from './DragonStance'
import {
  advanceJourney, approachFirefly, dragonScale, headTo, lodgeZ, newJourney, stopJourney, tapGrass, visitLodge,
} from './islandTravel'
import SkyDragon from './SkyDragon'
import SkyDragonV2 from './SkyDragonV2'

type IslandProps = {
  initialFamily: DragonFamily
  sky: DragonDesign
  wish: DragonDesign
  skyFullness: number
  wishFullness: number
}
type Location = 'center' | 'walking' | 'resting' | 'approaching' | 'lodge'
type Meal = 'waiting' | 'ready' | 'eating' | 'satisfied'
type Adventure = { found: number[]; lit: boolean }

function IslandLight({ twilight }: { twilight: boolean }) {
  const sky = useRef<HemisphereLight>(null)
  const sun = useRef<DirectionalLight>(null)
  useFrame((_, dt) => {
    if (!sky.current || !sun.current) return
    sky.current.intensity = MathUtils.damp(sky.current.intensity, twilight ? 1.02 : 1.4, 2.2, dt)
    sun.current.intensity = MathUtils.damp(sun.current.intensity, twilight ? 1.18 : 2.1, 2.2, dt)
  })
  return (
    <>
      <StudioReflectors toy polished />
      <hemisphereLight ref={sky} args={['#FFFDF7', '#E2D7F8', 1.4]} />
      <directionalLight ref={sun} position={[-5, 9, 5]} color="#FFF0D9" intensity={2.1}
        castShadow shadow-mapSize-width={1536} shadow-mapSize-height={1536}
        shadow-camera-left={-5.3} shadow-camera-right={5.3} shadow-camera-bottom={-5.3} shadow-camera-top={5.3}
        shadow-camera-near={1} shadow-camera-far={23} shadow-bias={-0.0002} shadow-normalBias={0.008}
        shadow-radius={4} shadow-intensity={0.66} />
      <directionalLight position={[3, 3, -6]} color="#FFECD4" intensity={1.25} />
    </>
  )
}

const directions = { ArrowUp: 0, ArrowDown: Math.PI, ArrowLeft: Math.PI / 2, ArrowRight: -Math.PI / 2 }

export default function CloudIslandPreview({ initialFamily, sky, wish, skyFullness, wishFullness }: IslandProps) {
  const [family, setFamily] = useState(initialFamily)
  const [reset, setReset] = useState(0)
  const [location, setLocation] = useState<Location>('center')
  const [meal, setMeal] = useState<Meal>('waiting')
  const [adventure, setAdventure] = useState<Adventure | null>(null)
  const [meeting, setMeeting] = useState<number | null>(null)
  const visiting = location === 'lodge'
  const walking = location === 'walking' || location === 'approaching'
  const searching = adventure !== null && !adventure.lit
  const twilight = searching || (visiting && adventure !== null)
  const gathered = searching && adventure.found.length === fireflies.length
  const returning = gathered && visiting && meal !== 'waiting'
  const flowers = useFlowerCode(adventure?.lit ? adventure.found : undefined)
  const inGarden = visiting && flowers.phase !== 'closed'
  const [cheer, setCheer] = useState(0)
  const actor = useRef<Group>(null)
  const lodge = useRef<Group>(null)
  const tray = useRef<Group>(null)
  const mealClock = useRef(0)
  const feeding = visiting && meal === 'eating' ? mealClock : undefined
  const lodgeReady = visiting && !inGarden && !returning && (meal === 'ready' || meal === 'satisfied')
  const egg = useEggCare(flowers, lodgeReady)
  const transfer = egg.motion?.kind === 'carry' ? egg.motion.time : undefined
  const reply = egg.motion?.kind === 'reply' ? egg.motion.time : undefined
  function advanceAction(dt: number) {
    if (feeding) mealClock.current += dt * (family === 'sky' ? 1 : 0.89)
    else if (flowers.spell) flowers.advanceSpell(dt)
    else if (egg.motion) egg.advanceMotion(dt)
  }
  const canOffer = lodgeReady && !egg.busy
  const acting = !!flowers.spell || egg.busy
  const journey = useRef(newJourney())
  const capture = useRef<AbortController | null>(null)
  const camera = useRef<{ position: Vector3 } | null>(null)
  const name = family === 'sky' ? '天空龙' : '星愿龙'
  const lodgeHint: Record<Meal, string> = {
    waiting: name + '回到云朵龙舍啦！',
    ready: '云莓免费，点一颗喂给' + name + '吧！',
    eating: name + '正在品尝云莓…',
    satisfied: name + '吃得好开心！摸摸它的头吧。',
  }

  const doorReady = useCallback(() => {
    setMeal(stage => stage === 'waiting' ? 'ready' : stage)
  }, [])
  const offerBerry = useCallback(() => {
    if (!canOffer) return
    mealClock.current = 0
    setMeal('eating')
  }, [canOffer])
  const offer = useMemo(() => ({ group: tray, activate: offerBerry }), [offerBerry])
  const finishMeal = useCallback(() => {
    setMeal(stage => stage === 'eating' ? 'satisfied' : stage)
  }, [])
  const reportLocation = useCallback(() => {
    const path = journey.current
    setMeeting(path.firefly)
    if (path.lodge) setLocation(path.moving ? 'approaching' : 'lodge')
    else setLocation(path.moving ? 'walking' : path.position.lengthSq() < 0.0025 ? 'center' : 'resting')
  }, [])
  const arrive = useCallback(() => {
    const path = journey.current
    const index = path.firefly
    if (index !== null) {
      path.firefly = null
      setAdventure(current => {
        if (!current || current.lit || current.found.includes(index)) return current
        return { ...current, found: [...current.found, index] }
      })
    }
    reportLocation()
    setCheer(value => value + 1)
  }, [reportLocation])
  const bugTargets = useMemo(() => fireflies.map(({ spot }, index) => ({
    group: createRef<Group>(),
    activate() {
      const path = journey.current
      if (path.lodge && !path.moving) return
      approachFirefly(path, spot, index)
      if (path.moving) reportLocation()
      else arrive()
    },
  })), [arrive, reportLocation])
  const lightLodge = useCallback(() => {
    setAdventure(current => current?.found.length === fireflies.length ? { ...current, lit: true } : current)
    setCheer(value => value + 1)
  }, [])
  const goToLodge = useCallback(() => {
    if (journey.current.lodge) return
    visitLodge(journey.current)
    reportLocation()
  }, [reportLocation])
  const landmark = useMemo(() => ({ group: lodge, activate: goToLodge }), [goToLodge])
  const landmarks = useMemo(() => {
    if (!visiting) return searching ? [landmark, ...bugTargets] : [landmark]
    if (flowers.phase === 'egg') return [egg.target]
    if (flowers.phase !== 'closed') return flowers.targets
    return egg.home ? [offer, egg.target] : [offer]
  }, [visiting, offer, searching, landmark, bugTargets, flowers.phase, flowers.targets, egg.home, egg.target])
  const tap = useCallback((ray: Ray) => {
    const path = journey.current
    if (path.lodge && !path.moving) return
    if (tapGrass(path, ray)) reportLocation()
  }, [reportLocation])
  const travel = useCallback((frame: StanceFrame, dt: number) => {
    const path = journey.current
    if (advanceJourney(path, frame, dt)) arrive()
    // The rig binds at its native scale, then moves as a single object.
    const dragon = actor.current
    if (dragon) {
      dragon.position.copy(path.position)
      dragon.rotation.y = path.yaw
      dragon.scale.setScalar(dragonScale)
    }
  }, [arrive])

  function startAdventure() {
    flowers.reset()
    setReset(value => value + 1)
    setAdventure({ found: [], lit: false })
  }
  function enterFlowers() {
    if (!canOffer) return
    setMeal('ready')
    if (egg.home) flowers.watch()
    else flowers.open()
  }
  function stop() {
    if (visiting) egg.leave()
    setMeal('waiting')
    stopJourney(journey.current)
    reportLocation()
  }
  function go(point: Vector3) {
    headTo(journey.current, point)
    reportLocation()
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (visiting || !Object.hasOwn(directions, event.key) || !camera.current) return
    event.preventDefault()
    const { x, z } = camera.current.position
    const angle = Math.atan2(x, z) + directions[event.key as keyof typeof directions]
    go(new Vector3(-Math.sin(angle), 0, -Math.cos(angle)).add(journey.current.position))
  }

  function hint() {
    if (visiting) {
      if (gathered) return '快看，它们要飞回灯里啦！'
      if (egg.busy || (egg.home && meal === 'ready' && !searching)) return eggHint(egg, family, false)
      if (meal === 'ready' && adventure?.lit) return flowers.discovered
        ? '星纹龙蛋藏在风铃花里，随时都能去看它。'
        : '回家灯亮啦！萤火虫跟上你的顺序，就是风铃花的暗号。'
      if (meal === 'ready' && searching) return '还有萤火虫在草地上等你。吃颗云莓再出发吧！'
      return lodgeHint[meal]
    }
    if (location === 'approaching') return name + '正走向云朵龙舍。'
    if (meeting !== null) return fireflies[meeting].name + '在朝' + name + '闪灯呢！'
    if (gathered) return '三只都跟上啦！点蓝屋顶，送它们回家吧。'
    if (searching) {
      const { found } = adventure
      if (!found.length) return '风吹散了灯里的萤火虫。点一点它们，让' + name + '去接吧！'
      return fireflies[found[found.length - 1]].name + '跟上啦！再找' + (found.length === 1 ? '两只' : '最后一只') + '吧。'
    }
    return walking ? '再点一处，' + name + '就会转弯。' : '点草地散步，点蓝屋顶回家。'
  }

  function progressLabel() {
    if (transfer) return <><Star size={16} />带蛋回家</>
    if (inGarden) {
      if (flowers.phase === 'egg') return <><Star size={16} />发现星纹龙蛋</>
      return <>风铃花的暗号 · {flowers.progress} / {fireflies.length}</>
    }
    if (egg.home && visiting && !searching) return <><Check size={16} />龙蛋安家啦</>
    if (adventure?.lit) return <><Check size={16} />回家灯亮啦</>
    return <>点亮回家灯 · {adventure?.found.length} / {fireflies.length}</>
  }

  return (
    <div role="group" aria-label="浮岛探索" onKeyDown={event => {
      if (event.key === 'Escape' && (visiting || walking)) {
        event.preventDefault()
        if (inGarden) egg.leave()
        else stop()
      }
    }}>
      <div className="relative h-[clamp(20rem,105vw,32rem)] bg-[#BDE7FF] md:h-[clamp(25rem,calc(100svh-15rem),48rem)] [@media(max-height:480px)]:h-[75svh]">
        <div className="h-full touch-none cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600"
          tabIndex={0} role="group" aria-label={flowers.phase === 'egg' ? '轻点星纹龙蛋，听它回应。按 Esc 回龙舍。'
            : inGarden ? '风铃花的暗号。按顺序点花或下方的名字，按 Esc 回龙舍。'
            : visiting && egg.home ? '云朵龙舍，点龙蛋听回应，点云莓喂小龙，按 Esc 返回浮岛。'
            : visiting ? '云朵龙舍，点云莓喂小龙，按 Esc 返回浮岛。'
            : searching ? '点亮回家灯。点萤火虫或用下方名字接它们，点龙舍回家，按 Esc 停下。'
            : name + '的云朵练习岛。点龙舍靠近，点草地或用方向键行走，按 Esc 停下。'}
          onKeyDown={keyboard}>
          <Canvas camera={{ fov: islandFov, near: 0.1, far: 100, position: [0, 9, 12] }}
            onCreated={state => { camera.current = state.camera }}
            frameloop="demand" shadows flat dpr={[1, 1.6]} gl={{ antialias: true }}>
            <IslandCamera reset={reset} visiting={visiting} garden={inGarden && !transfer} onDoorReady={doorReady} />
            <IslandLight twilight={twilight} />
            <CloudSky twilight={twilight} />
            <CloudMeadow />
            <CloudGarden />
            <group ref={lodge} position={[0, 0, lodgeZ]}>
              <CloudLodge visiting={visiting} lamp={!adventure ? 'normal' : adventure.lit ? 'lit' : 'dark'} />
            </group>
            <StarTrail journey={journey} />
            <group ref={actor} key={family}>
              <IdlePreview enabled capture={capture} expression="gentle" posture="stand" stanceTarget="stand"
                family={family} walking={walking} cheer={cheer} landmarks={landmarks}
                feeding={feeding} spell={flowers.spell} eggMotion={egg.motion} advanceAction={advanceAction} onGroundTap={tap}
                travel={travel} stage={<IslandFootprints />}>
                <Polished.Provider value>
                  {family === 'sky'
                    ? <SkyDragonV2 design={sky} version="softJoy" enhanced relaxed posture="stand" fullness={skyFullness} blendJoints />
                    : <SkyDragon design={wish} wish softMuzzle enhanced canFeed posture="stand" fullness={wishFullness} blendJoints />}
                </Polished.Provider>
              </IdlePreview>
            </group>
            {searching && (
              <FireflyFlight journey={journey} targets={bugTargets} found={adventure.found}
                visiting={visiting} returning={returning} onLit={lightLodge} />
            )}
            {visiting && (
              <group position={[1, 0, -1.72]} rotation-y={MathUtils.degToRad(24)}>
                {inGarden && <BellGarden code={flowers} family={family} actor={actor} transfer={transfer} />}
                {(inGarden ? flowers.phase === 'egg' || flowers.phase === 'spell' : egg.home) && (
                  <LodgeEgg advance={egg.advance} shell={egg.target.group} reply={reply} transfer={transfer}
                    family={family} actor={actor} spell={flowers.spell} inGarden={inGarden} />
                )}
              </group>
            )}
            {visiting && !inGarden && (
              <CloudberryTray key={'tray-' + family} actor={actor} tray={tray} family={family}
                feeding={feeding} onFinish={finishMeal} />
            )}
          </Canvas>
        </div>
        <SegmentedControl.Root aria-label="同行的小龙" disabled={acting} value={family}
          onValueChange={value => {
            if (value === family || (value !== 'sky' && value !== 'wish')) return
            setMeal(stage => stage === 'waiting' ? 'waiting' : 'ready')
            setFamily(value)
          }}
          className="!absolute left-3 bottom-3 !bg-white sm:bottom-auto sm:top-3" size={{ initial: '2', md: '3' }}>
          <SegmentedControl.Item value="sky">天空龙</SegmentedControl.Item>
          <SegmentedControl.Item value="wish">星愿龙</SegmentedControl.Item>
        </SegmentedControl.Root>
        {adventure && (
          <Badge size="3" variant="solid" color="amber"
            className="pointer-events-none !absolute top-3 left-3 sm:top-auto sm:bottom-3">
            {progressLabel()}
          </Badge>
        )}
        {!visiting && (
          <Button className="!absolute right-3 bottom-3 sm:bottom-auto sm:top-3" type="button" variant="surface" color="blue"
            onClick={() => setReset(value => value + 1)}><RotateCw size={16} />全景</Button>
        )}
      </div>
      {inGarden ? <FlowerControls code={flowers} family={family} care={egg} /> :
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 sm:px-5">
        <p role="status" className={`text-sm font-bold text-sky-900 ${searching && !visiting && !gathered ? 'basis-full' : ''}`}>
          {hint()}
          {!searching && !(egg.home && visiting) && <span className="hidden md:inline">拖动旋转，双指或滚轮缩放。</span>}
        </p>
        {visiting && egg.home && (
          <div role="group" aria-label="云朵窝" className="flex items-center gap-2">
            <SoundButton code={flowers} />
            <EggButton care={egg} />
          </div>
        )}
        {searching && !visiting && !gathered && (
          <div role="group" aria-label="接萤火虫" className="flex flex-wrap gap-2">
            {fireflies.map((bug, i) => {
              const joined = adventure.found.includes(i)
              return (
                <Button key={bug.name} type="button" size="3" variant={meeting === i ? 'solid' : 'soft'} disabled={joined}
                  color={i === 0 ? 'amber' : i === 1 ? 'pink' : 'teal'}
                  aria-pressed={meeting === i} aria-label={joined ? bug.name + '已跟上' : '去接' + bug.name}
                  onClick={bugTargets[i].activate}>
                  {joined && <Check size={15} />}{bug.name}
                </Button>
              )
            })}
          </div>
        )}
        <div className="ml-auto flex flex-wrap justify-end gap-2">
          {!searching && !visiting && !walking && (
            <Button type="button" size="3" color="amber" onClick={startAdventure}>
              <Star size={16} fill="#FFF6CE" />{adventure?.lit ? '再玩一次' : '点亮回家灯'}
            </Button>
          )}
          {location === 'resting' && !searching && (
            <Button type="button" size="3" variant="soft" color="blue" onClick={() => go(new Vector3())}>
              <Target size={16} />回岛心
            </Button>
          )}
          {visiting ? (
            <>
              {adventure?.lit && (
                <Button type="button" size="3" color={egg.home ? 'blue' : 'amber'} variant={egg.home ? 'soft' : 'solid'}
                  disabled={!canOffer} onClick={enterFlowers}>
                  {egg.home ? <><RotateCw size={16} />再玩暗号</>
                    : <><Star size={16} fill="#FFF6CE" />{flowers.discovered ? '看看龙蛋' : '风铃花的暗号'}</>}
                </Button>
              )}
              <Button type="button" size="3" color="pink" disabled={!canOffer} onClick={offerBerry}>
                {returning ? '点灯中…' : feeding ? '品尝中…' : meal === 'satisfied' ? '再喂一颗' : '喂云莓'}
              </Button>
              <Button type="button" size="3" variant="soft" color="blue" onClick={stop}><Undo2 size={16} />返回浮岛</Button>
            </>
          ) : walking ? (
            <Button type="button" size="3" color="orange" onClick={stop}><Pause size={16} />停下</Button>
          ) : (
            <Button type="button" size="3" color="blue" onClick={goToLodge}>
              <Star size={16} fill="#FFD675" />{gathered ? '回家点灯' : '去龙舍'}
            </Button>
          )}
        </div>
      </div>}
    </div>
  )
}
