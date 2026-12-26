'use client'

import { useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { EvolutionEvent } from '@rosie/spirit-pets'
import { CelebrationPreview } from './CelebrationPreview'
import { AppDialog, BookOpen, LearningIcon, PageShell, RotateCw, StickerCard } from '@rosie/ui'
import { Badge, Button, IconButton } from '@rosie/ui/themes'
import {
  SpiritAvatar, SpiritGallery, SpiritProgress, SpiritResources, SpiritStory,
  diets, ids, learningProgress, progressFor, resources, spiritById, suggestedOutfit,
  type ElementId, type Outfit, type PetId, type Resource, type Stage,
} from '@rosie/spirit-pets'
import { initialPixiu, pixiuQuestionCount, PixiuPractice, type PixiuState } from './PixiuPractice'
import { invitations } from './personal'
import { DecorationPreview } from './DecorationPreview'
import { advanceDays, frames, movement, practice as settleDemo, sample, type DemoPets } from './previewGrowth'
import { PreviewBag, type Wallet } from './PreviewBag'

const SpiritPlacement = dynamic(() => import('./SpiritPlacement').then(m => m.SpiritPlacement), {
  loading: () => <div className="grid aspect-video place-items-center">正在布置场景…</div>,
})

type PreviewProps = {
  initialPet: PetId
  initialStage?: Stage
  initialTransparent: boolean
}

type Drawer = 'story' | 'grow' | 'bag' | 'reset'
const demoWallet: Wallet = {
  star: 268, moon: 126, sun: 38, cloud: 156, tomato: 40, coins: 0, stock: { feast:1, berry:2 }, claimed: false,
}
const earnings: Record<Resource, number[]> = {
  star:[15,150,300], moon:[10,100,200], cloud:[5,20,40], sun:[1,5,10], tomato:[1,3,6],
}

function demoOutfits(): Partial<Record<PetId, Outfit>> {
  return Object.fromEntries(ids.map(id => [id, suggestedOutfit(id)]))
}

export default function SpiritPreview({ initialPet, initialStage, initialTransparent }: PreviewProps) {
  const [id, setId] = useState(initialPet)
  const [preview, setPreview] = useState(initialStage)
  const [transparent, setTransparent] = useState(initialTransparent)
  const [sequence, setSequence] = useState(false)
  const [event, showEvent] = useState<EvolutionEvent>()
  const [drawer, setDrawer] = useState<Drawer | null>(null)
  const [pets, setPets] = useState<DemoPets>(sample)
  const [outfits, setOutfits] = useState(demoOutfits)
  const [reduce, setReduce] = useState(false)
  const [holiday, setHoliday] = useState(false)
  const [wallet, setWallet] = useState(demoWallet)
  const [bells, setBells] = useState<ElementId[]>([])
  const [pixiu, setPixiu] = useState(initialPixiu)
  const [notice, setNotice] = useState('')
  const storyButton = useRef<HTMLButtonElement>(null)
  const growButton = useRef<HTMLButtonElement>(null)
  const experience = frames(pets)
  const current = pets[id]
  const outfit = outfits[id] ?? {}
  const pet = spiritById(id)
  const total = experience[id] ?? 0
  const progress = progressFor(total)
  const isPixiu = id === 'pixiu'

  function reset(fromStart: boolean) {
    setPets(fromStart ? {} : sample)
    setOutfits(demoOutfits())
    setHoliday(false)
    showEvent(undefined)
    setWallet(demoWallet)
    setBells([])
    setPixiu(initialPixiu)
    setId('baize')
    setPreview(undefined)
    setTransparent(false)
    setSequence(false)
    setDrawer(null)
    setNotice('')
  }

  function showCurrent() {
    setPreview(undefined)
    setSequence(false)
  }

  function openGrowth() {
    showCurrent()
    setNotice('')
    setDrawer('grow')
  }

  function advance(days: number) {
    setPixiu({ ...pixiu, day:pixiu.day+days, rounds:0 })
    setWallet({ ...wallet, claimed:false })
    setPets(advanceDays(pets,days,pixiu.gems >= pixiuQuestionCount,holiday))
    showCurrent()
    setNotice(holiday ? '假期保护中，饱腹和灵力保持不变。' : '已过去 ' + days + ' 天。')
  }

  function earn(source: Resource | 'pixiu', count: number, label: string, reason: EvolutionEvent['reason']) {
    const next = settleDemo(pets,pixiu.day,source,count)
    const change = movement(pets,next,id)
    setPets(next)
    if (source !== 'pixiu') {
      setWallet({ ...wallet, [source]:wallet[source]+count })
      if (source !== 'tomato' && !bells.includes(source)) setBells([...bells,source])
    }
    showCurrent()
    if (!isPixiu || change.grew) setDrawer(null)
    const share = id !== 'baize' ? movement(pets,next,'baize').gain : 0
    setNotice([label, !current && '领养了' + pet.nick, change.gain && pet.nick + ' +' + change.gain + ' EXP',
      share && '白泽 +' + share + ' EXP', change.restored && '恢复一级'].filter(Boolean).join(' · '))
    if (change.grew) {
      setTransparent(false)
      showEvent({ id:'simulation', pet:id, before:change.before, after:change.after, gain:change.gain,
        reason:change.restored ? 'restore' : reason })
    }
  }

  function practice(value: PixiuState, amount: number, label: string) {
    if (value.day > pixiu.day) return advance(value.day-pixiu.day)
    setPixiu(value)
    if (amount > 0) earn('pixiu',amount,label,value.rounds > pixiu.rounds ? 'challenge' : amount === 1 ? 'correct' : 'master')
    else setNotice('')
  }

  return (
    <PageShell
      title="灵宠成长图鉴"
      subtitle="模拟养成 · 刷新后重置"
      tone="mint" width="wide" backHref="/demos" backLabel="返回 Demo 总入口"
      actions={
        <>
          <AppDialog
            title="模拟背包" presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
            open={drawer === 'bag'} onOpenChange={open => setDrawer(open ? 'bag' : null)}
            trigger={<Button variant="soft"><LearningIcon name="wallet" />背包</Button>}
          >
            <PreviewBag wallet={wallet} onChange={setWallet} id={id} experience={experience}
              pets={pets} onFeed={setPets} outfits={outfits} reduce={reduce} />
          </AppDialog>
          <AppDialog
            title="重置模拟进度" presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
            description="将清空这次模拟的经验、背包和挑战记录。"
            open={drawer === 'reset'} onOpenChange={open => setDrawer(open ? 'reset' : null)}
            trigger={<IconButton aria-label="重置模拟进度" variant="soft" color="gray"><RotateCw size={16} /></IconButton>}
          >
            <div className="grid gap-3">
              <Button size="3" onClick={() => reset(false)}>恢复示例 · 白泽 Lv.4</Button>
              <Button size="3" variant="soft" onClick={() => reset(true)}>从领养第一只灵宠开始</Button>
            </div>
          </AppDialog>
        </>
      }
    >
      <SpiritGallery
        previewTools={<DecorationPreview id={id} stage={preview ?? progress.stage} outfit={outfit} reduce={reduce}
          paused={drawer !== null || !!event} change={value => setOutfits({ ...outfits, [id]:value })} />}
        pet={pet} experience={experience} stage={preview ?? progress.stage}
        previewAll suspended={reduce || drawer !== null || !!event} sequence={sequence} setSequence={setSequence}
        placement={transparent ? <SpiritPlacement pet={pet} outfit={outfit} stage={preview ?? progress.stage} suspended={reduce || drawer !== null || !!event} /> : null}
        onPet={value => {
          setId(value)
          setPreview(undefined)
          setNotice('')
        }}
        onStage={setPreview}
        onMode={setTransparent}
      >
        <StickerCard as="article" className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-bold">{pet.nick}</h2>
                <Badge size="2" color="teal" radius="full">{pet.role}</Badge>
              </div>
              <p className="text-text-secondary mt-1 text-sm">{pet.name} · {pet.pinyin}</p>
            </div>
            <Button ref={storyButton} variant="soft" onClick={() => setDrawer('story')}>
              <BookOpen size={16} />读故事
            </Button>
          </div>

          <SpiritProgress pet={pet} total={experience[id]} points={current?.points} lost={current?.lost}
            recovery={current?.recovery} notice={notice} invitation={invitations[id]} showNextArt />
          <div className="flex flex-wrap items-center gap-2">
            <Badge size="2">第 {pixiu.day} 天</Badge>
            {current && <>
              <Badge size="2" color="amber">饱腹 {current.satiety}</Badge>
              <Badge size="2" color="teal">灵力 {current.energy}</Badge>
            </>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="soft" onClick={() => advance(1)}>下一天</Button>
            <Button variant="soft" onClick={() => advance(7)}>一周后</Button>
            <Button variant={holiday ? 'solid' : 'soft'} aria-pressed={holiday} onClick={() => setHoliday(!holiday)}>
              假期保护{holiday ? '开' : '关'}
            </Button>
          </div>

          {isPixiu ? (
            <div className="flex flex-wrap gap-2">
              <Badge size="2" color="violet">💎 知识宝石 × {pixiu.gems}</Badge>
              <Badge size="2" color="teal">{pixiu.rounds ? '今天已挑战 ' + pixiu.rounds + ' 轮' : '四科任选一科'}</Badge>
            </div>
          ) : (
            <SpiritResources id={id} wallet={wallet} bells={bells} />
          )}
          <Button ref={growButton} size="4" onClick={openGrowth}>
            {isPixiu ? '错题巩固与每日挑战' : id === 'jiuweihu' ? '模拟专注' : '模拟练习'}
          </Button>
        </StickerCard>
      </SpiritGallery>
      <CelebrationPreview outfit={outfit} reduce={reduce} setReduce={setReduce} id={id} stage={preview ?? progress.stage}
        event={event} open={showEvent} growButton={growButton} />

      <AppDialog
        title={isPixiu ? '金宝的练习场' : '模拟学习 · ' + pet.nick}
        icon={<SpiritAvatar id={id} stage={progress.stage} size={36} />}
        presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
        returnFocusRef={growButton} open={drawer === 'grow'} onOpenChange={open => setDrawer(open ? 'grow' : null)}
      >
        {isPixiu ? (
          <div className="grid gap-3">
            <strong aria-live="polite">
              Lv.{progress.stage} · {learningProgress(total,current?.points,current?.lost,current?.recovery).text}　{notice}
            </strong>
            <PixiuPractice value={pixiu} onEarn={practice} quote={amount => movement(pets,settleDemo(pets,pixiu.day,'pixiu',amount),'pixiu').gain} />
          </div>
        ) : (
          <div className="grid gap-4">
            <p className="text-text-secondary text-sm">选择本次实际所得，奖励存入背包。{id === 'qinglong' ? '每天前 40 朵云每朵加 1 点经验，之后每朵加 0.5 点。'
          : id === 'baize' ? '青龙实际经验的 25% 直接分享，其他三科分享每天最多 15 点。'
          : '每天前 10 点经验全额获得，之后减半，最多 15 点。'}</p>
            {diets[id].map(key => <div key={key} className="grid gap-2">
              <strong>{resources[key].icon} {resources[key].label}</strong>
              <div className="grid grid-cols-3 gap-2">
                {earnings[key].map(count => {
                  const { gain } = movement(pets,settleDemo(pets,pixiu.day,key,count),id)
                  return <Button key={count} variant="soft" style={{height:'auto', padding:'8px 0'}}
                    onClick={() => earn(key,count,resources[key].label+' +'+count,key === 'tomato' ? 'tomato' : 'practice')}>
                    <span className="grid gap-1">+{count}
                      <span className="text-xs">+{gain} EXP</span>
                    </span>
                  </Button>
                })}
              </div>
            </div>)}
          </div>
        )}
      </AppDialog>
      <SpiritStory
        key={id} pet={pet} open={drawer === 'story'} returnFocusRef={storyButton}
        onOpenChange={open => setDrawer(open ? 'story' : null)}
      />
    </PageShell>
  )
}
