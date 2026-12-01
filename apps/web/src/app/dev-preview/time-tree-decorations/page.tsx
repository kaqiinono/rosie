'use client'

import { useState } from 'react'
import { AppDialog, PageShell, StickerCard } from '@rosie/ui'
import { Button, SegmentedControl } from '@rosie/ui/themes'
import DecorationPlacementTabs from '@/components/time-tree/DecorationPlacementTabs'
import ScatteredBubbles from '@/components/time-tree/ScatteredBubbles'
import Bubbles, { type BubbleState } from '@/components/tree-demo/garden/Bubbles'
import Sky from '@/components/tree-demo/garden/Sky'
import TreeScene, { type ItemKind } from '@/components/tree-demo/garden/TreeScene'
import { buildRegions } from '@/components/tree-demo/garden/layout'
import { DEFAULT_K, DEFAULT_N, type Bud, type GardenState } from '@/components/tree-demo/garden/model'
import '@/components/tree-demo/garden/garden.css'
import DecorationArt from '@/components/tree-demo/garden/DecorationArt'
import SceneDecorations, { visibleSceneDecorations, type DisplayedDecorations } from '@/components/tree-demo/garden/SceneDecorations'
import decorationStyles from '@/components/tree-demo/garden/SceneDecorations.module.css'
import DecorationExchangePanel from './DecorationExchangePanel'
import { initialExchange } from './exchange'
import styles from './preview.module.css'

const demoDecorations: Record<'regular' | 'dense', DisplayedDecorations> = {
  regular: { trunk: 'acorn-treehouse', 'left-root': 'firefly-lamp' },
  dense: { trunk: 'acorn-treehouse', 'left-root': 'mushrooms', 'right-root': 'rabbit' },
}

const scene: GardenState = {
  today: '2026-12-01',
  buds: [
    { id: 'reading', name: '朗读课文', subject: 'chinese', priority: 'P1', minutes: 15, dateKey: '2026-12-01', overdue: false },
    { id: 'math', name: '口算练习', subject: 'math', priority: 'P2', minutes: 20, dateKey: '2026-12-01', overdue: false },
    { id: 'english', name: '单词跟读', subject: 'english', priority: 'P2', minutes: 10, dateKey: '2026-12-01', overdue: false },
  ],
  flowers: [
    { id: 'math-flower', name: '数学花', subject: 'math', dateKey: '2026-12-01', makeup: false, stage: 3 },
    { id: 'english-flower', name: '英语花', subject: 'english', dateKey: '2026-12-02', makeup: false, stage: 2 },
  ],
  apples: [
    { id: 'red-apple', kind: 'chinese', dateKey: '2026-11-30' },
    { id: 'yellow-apple', kind: 'math', dateKey: '2026-11-30' },
    { id: 'rainbow-apple', kind: 'rainbow', from: 'english', dateKey: '2026-12-01' },
  ],
  stones: { chinese: 0, math: 0, english: 0, life: 0 },
  remainder: { chinese: 0, math: 0, english: 0 },
  stoneTotal: 0,
  pity: 0,
  rings: 3,
  aliveHistory: ['2026-11-30'],
  sun: 0,
  water: 0,
  streak: 0,
  lastPopDay: null,
  afterSchool: true,
  bubbles: ['reading', 'math', 'english'],
  bubbleSlots: { reading: 0, math: 1, english: 2 },
  popsToday: 0,
  goalGiven: false,
  lastPopAt: 0,
  combo: 0,
  exchanges: 0,
  totalPops: 0,
  settings: { k: DEFAULT_K, n: DEFAULT_N },
  diary: [],
}

const lifeSamples = ['收拾书包', '作业登记', '洗漱', '好好吃饭', '专注十五分钟', '整理书桌', '准备水杯']
const denseBuds: Bud[] = [...scene.buds, ...lifeSamples.map((name, index): Bud => ({
  id: `life-${index}`, name, subject: 'life', priority: 'P2', minutes: 0, dateKey: scene.today, overdue: false,
}))]
const denseScene: GardenState = {
  ...scene,
  buds: denseBuds,
  bubbles: denseBuds.map(bud => bud.id),
  bubbleSlots: Object.fromEntries(denseBuds.map((bud, index) => [bud.id, index])),
}
const sceneRegions = { regular: buildRegions(scene), dense: buildRegions(denseScene) }
const hidden = new Set<string>()
const bubbleStates: Record<string, BubbleState> = Object.fromEntries(denseBuds.map(bud => [bud.id, 'ready']))

const fruitNames: Record<GardenState['apples'][number]['kind'], string> = {
  chinese: '语文苹果', math: '数学苹果', english: '英语苹果', life: '生活果实', rainbow: '彩虹果',
}

export default function TimeTreeDecorationsPreview() {
  const [mode, setMode] = useState<'preview' | 'exchange'>('preview')
  const [daypart, setDaypart] = useState<'day' | 'night'>('day')
  const [preset, setPreset] = useState<'regular' | 'dense'>('dense')
  const [choices, setChoices] = useState(demoDecorations)
  const [visibleBubbles, setVisibleBubbles] = useState<ReadonlySet<string> | null>(null)
  const [exchange, setExchange] = useState(initialExchange)
  const [sample, setSample] = useState('')
  const night = daypart === 'night'
  const rehearsing = mode === 'exchange'
  const dense = preset === 'dense'
  const previewScene = dense ? denseScene : scene
  const displayed = choices[preset]
  const sceneDecorations = rehearsing ? visibleSceneDecorations(exchange.owned, exchange.now) : displayed
  const stored = dense && visibleBubbles ? denseBuds.filter(bud => !visibleBubbles.has(bud.id)) : []

  function setDisplayed(decorations: DisplayedDecorations) {
    setChoices(current => ({ ...current, [preset]: decorations }))
  }

  function showBubble(id: string) {
    const bud = previewScene.buds.find(bud => bud.id === id)
    if (bud) setSample(bud.minutes ? `${bud.name} · ${bud.minutes} 分钟` : bud.name)
  }

  function showTreeItem(kind: ItemKind, id: string) {
    if (kind === 'apple') {
      const apple = scene.apples.find(apple => apple.id === id)
      if (apple) setSample(fruitNames[apple.kind])
    } else if (kind === 'flower') {
      const flower = scene.flowers.find(flower => flower.id === id)
      if (flower) setSample(flower.name)
    } else {
      showBubble(id)
    }
  }

  return (
    <PageShell title="生命树装饰" width="wide" backHref="/demos" backLabel="返回 Demo 总入口">
      <SegmentedControl.Root className="mb-4" aria-label="Demo 模式" value={mode}
        onValueChange={value => setMode(value === 'exchange' ? 'exchange' : 'preview')}>
        <SegmentedControl.Item value="preview">自由试摆</SegmentedControl.Item>
        <SegmentedControl.Item value="exchange">兑换演练</SegmentedControl.Item>
      </SegmentedControl.Root>
      <div className={styles.demo}>
        <StickerCard as="section" aria-label="装饰场景" tone="paper" className={styles.scenario}>
          <div className={styles.toolbar}>
            <SegmentedControl.Root aria-label="场景时间" value={daypart}
              onValueChange={value => setDaypart(value === 'night' ? 'night' : 'day')}>
              <SegmentedControl.Item value="day">白天</SegmentedControl.Item>
              <SegmentedControl.Item value="night">夜晚</SegmentedControl.Item>
            </SegmentedControl.Root>
            <SegmentedControl.Root aria-label="泡泡密度" value={preset}
              onValueChange={value => {
                setPreset(value === 'dense' ? 'dense' : 'regular')
                setVisibleBubbles(null)
                setSample('')
              }}>
              <SegmentedControl.Item value="regular">普通场景</SegmentedControl.Item>
              <SegmentedControl.Item value="dense">泡泡密集</SegmentedControl.Item>
            </SegmentedControl.Root>
            {!rehearsing && (
              <div className="flex flex-wrap gap-2">
                <Button size="2" variant="soft" color="gray" onClick={() => setDisplayed({})}>清空装饰</Button>
                <Button size="2" variant="soft" onClick={() => setDisplayed(demoDecorations[preset])}>恢复默认搭配</Button>
              </div>
            )}
          </div>
          <div className={`tg-scene ${styles.scene} ${dense ? styles.dense : ''}`} data-daypart={daypart}>
            <Sky daypart={daypart} />
            <div className={`tg-tree-wrap ${styles.tree} ${decorationStyles.viewport}`}>
              <TreeScene state={previewScene} regions={sceneRegions[preset]} fresh={{}} hidden={hidden}
                onItem={showTreeItem} onRegion={region => setSample(`${region.label} ${region.sub}`)}
                decorations={<SceneDecorations displayed={sceneDecorations} night={night} spread={dense} />} />
            </div>
            {dense ? (
              <div className={styles.denseBubbles}>
                <ScatteredBubbles bubbles={denseScene.buds} slots={denseScene.bubbleSlots}
                  states={bubbleStates} onOpen={showBubble} onVisibleChange={setVisibleBubbles} released={false} />
              </div>
            ) : (
              <div className={`tg-bubble-area tg-bubble-area--scattered ${styles.bubbles}`}>
                <Bubbles bubbles={scene.buds} slots={scene.bubbleSlots} states={bubbleStates} onOpen={showBubble} />
              </div>
            )}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className={`${styles.sample} min-w-0 flex-1 text-text-secondary`} role="status">{sample}</p>
            {dense && (
              <AppDialog title="泡泡箱" trigger={
                <Button size="1" variant="soft" disabled={!stored.length}>泡泡箱 {stored.length}</Button>
              }>
                {stored.length ? (
                  <ul className="divide-y divide-kid-line">
                    {stored.map(bud => <li key={bud.id} className="py-2">{bud.name}</li>)}
                  </ul>
                ) : <p>泡泡都在场景里。</p>}
              </AppDialog>
            )}
          </div>
        </StickerCard>

        {rehearsing ? (
          <DecorationExchangePanel state={exchange} setState={setExchange} night={night} />
        ) : (
          <StickerCard as="section" aria-labelledby="decoration-picker" tone="paper" className="min-w-0">
            <h2 id="decoration-picker" className="mb-3 text-lg font-bold">选个摆件</h2>
            <DecorationPlacementTabs listClassName={styles.tabs}>
              {({ id, position }, items) => (
                <>
                  <div className="my-3 flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{position}</p>
                    <Button size="2" variant="soft" color="gray" disabled={!displayed[id]}
                      onClick={() => setDisplayed({ ...displayed, [id]: undefined })}>
                      收起这件
                    </Button>
                  </div>
                  <div className={styles.options}>
                    {items.map(item => (
                      <Button key={item.id} variant={displayed[id] === item.id ? 'solid' : 'soft'} color="grass"
                        aria-pressed={displayed[id] === item.id} className={styles.option}
                        onClick={() => setDisplayed({ ...displayed, [id]: item.id })}>
                        <svg aria-hidden="true" viewBox="0 0 72 72" className={styles.thumbnail}>
                          <DecorationArt id={item.id} night={night} />
                        </svg>
                        <span>{item.name}</span>
                      </Button>
                    ))}
                  </div>
                </>
              )}
            </DecorationPlacementTabs>
          </StickerCard>
        )}
      </div>
    </PageShell>
  )
}
