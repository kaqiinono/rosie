'use client'

import { useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { EvolutionEvent } from '@rosie/spirit-pets'
import { CelebrationPreview } from './CelebrationPreview'
import { AppDialog, BookOpen, LearningIcon, PageShell, RotateCw, StickerCard } from '@rosie/ui'
import { Badge, Button, IconButton } from '@rosie/ui/themes'
import {
  FeedPanel, SpiritAvatar, SpiritGallery, SpiritProgress, SpiritResources, SpiritStory,
  elements, feedQuote, maxXp, progressFor, spiritById,
  type ElementId, type Experience, type PetId, type Portions, type Stage,
} from '@rosie/spirit-pets'
import { initialPixiu, PixiuPractice, type PixiuState } from './PixiuPractice'
import { PreviewBag, restockWallet, type Wallet } from './PreviewBag'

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
  star: 268, moon: 126, sun: 38, cloud: 156, tomato: 40, coins: 0, stock: {}, claimed: false,
}
const unclaimed: Experience = {
  baize: null, qinglong: null, xuanwu: null, unicorn: null,
  suanni: null, jiuweihu: null, pixiu: null,
}
const sample: Experience = { ...unclaimed, baize: 377 }
const invitations: Record<PetId, string> = {
  baize: '第一次见面，给朵朵一个家吧！',
  qinglong: '完成一次语文练习，青青就会展开画卷来找你。',
  xuanwu: '做完一道数学题，叫醒小龟和小蛇。',
  unicorn: '完成一次英语练习，邀请 Luna 到你的花园。',
  suanni: '完成一场口算，和焰焰一起出发登山。',
  jiuweihu: '收获第一颗专注番茄，墨墨就来陪你学习。',
  pixiu: '第一次订正错题或完成任意一科的每日挑战，就能领养金宝。',
}

export default function SpiritPreview({ initialPet, initialStage, initialTransparent }: PreviewProps) {
  const [id, setId] = useState(initialPet)
  const [preview, setPreview] = useState(initialStage)
  const [transparent, setTransparent] = useState(initialTransparent)
  const [sequence, setSequence] = useState(false)
  const [event,showEvent] = useState<EvolutionEvent>()
  const [drawer, setDrawer] = useState<Drawer | null>(null)
  const [experience, setExperience] = useState(sample)
  const [wallet, setWallet] = useState(demoWallet)
  const [bells, setBells] = useState<ElementId[]>([])
  const [pixiu, setPixiu] = useState(initialPixiu)
  const [notice, setNotice] = useState('')
  const storyButton = useRef<HTMLButtonElement>(null)
  const growButton = useRef<HTMLButtonElement>(null)
  const pet = spiritById(id)
  const adopted = experience[id] !== null
  const total = experience[id] ?? 0
  const progress = progressFor(total)
  const isPixiu = id === 'pixiu'

  function reset(fromStart: boolean) {
    setExperience(fromStart ? unclaimed : sample)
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
    if (!adopted && !isPixiu) {
      setExperience({ ...experience, [id]: 0 })
      setNotice(`领养成功！${pet.nick}从 Lv.1 开始陪你学习。`)
      return
    }
    setDrawer('grow')
  }

  function earn(amount: number, label: string, portions?: Portions) {
    const newTotal = Math.min(maxXp, total + amount)
    const after = progressFor(newTotal)
    const evolved = after.stage > progress.stage
    setExperience({ ...experience, [id]: newTotal })
    showCurrent()
    if (!isPixiu || evolved) setDrawer(null)
    const result = evolved
      ? `进化到 Lv.${after.stage} · ${pet.stages[after.stage - 1].name}！`
      : adopted ? label : `领养了${pet.nick}！`
    setNotice(newTotal > total ? `${result}  +${newTotal - total} EXP` : '已满级，本次练习不再增加经验。')
    if (evolved || portions) {
      setTransparent(false)
      showEvent({ ...portions,id:'simulation',pet:id,before:total,after:newTotal,
        reason:isPixiu ? 'challenge' : id === 'jiuweihu' ? 'tomato' : 'feed' })
    }
  }

  function feed(amounts: Portions) {
    const quote = feedQuote(id, total, wallet, amounts)
    if (!adopted || !quote) return
    setWallet({ ...wallet, ...quote.after })
    if (id === 'baize') {
      setBells(elements.filter(key => bells.includes(key) || amounts[key] > 0))
    }
    earn(quote.gain, `${pet.nick}吃饱啦！`, amounts)
  }

  function practice(value: PixiuState, amount: number, label: string) {
    setPixiu(value)
    if (amount > 0) earn(amount, label)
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
            <PreviewBag wallet={wallet} onChange={setWallet} id={id} experience={experience} />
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
      <CelebrationPreview id={id} stage={preview ?? progress.stage} event={event} open={showEvent} />
      <SpiritGallery
        pet={pet} experience={experience} stage={preview ?? progress.stage}
        previewAll suspended={drawer !== null || !!event} sequence={sequence} setSequence={setSequence}
        placement={transparent ? <SpiritPlacement pet={pet} stage={preview ?? progress.stage} suspended={drawer !== null || !!event} /> : null}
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

          <SpiritProgress pet={pet} total={experience[id]} notice={notice} invitation={invitations[id]} showNextArt />

          {isPixiu ? (
            <div className="flex flex-wrap gap-2">
              <Badge size="2" color="violet">💎 知识宝石 × {pixiu.gems}</Badge>
              <Badge size="2" color="teal">{pixiu.settled ? '今天已挑战' : '四科任选一科'}</Badge>
            </div>
          ) : (
            <SpiritResources id={id} wallet={wallet} bells={bells} />
          )}
          <Button
            ref={growButton} size="4" disabled={progress.full && !isPixiu}
            onClick={openGrowth}
          >
            {isPixiu ? '错题巩固与每日挑战' : !adopted ? `模拟领养${pet.nick}` :
              progress.full ? '已满级' : id === 'jiuweihu' ? '喂给墨墨番茄' : `模拟投喂 · ${pet.nick}`}
          </Button>
        </StickerCard>
      </SpiritGallery>

      <AppDialog
        title={isPixiu ? '金宝的练习场' : `投喂${pet.nick}`}
        icon={<SpiritAvatar id={id} stage={progress.stage} size={36} />}
        presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
        returnFocusRef={growButton} open={drawer === 'grow'} onOpenChange={open => setDrawer(open ? 'grow' : null)}
      >
        {isPixiu ? (
          <div className="grid gap-3">
            <strong aria-live="polite">
              Lv.{progress.stage} · {progress.full ? '已满级' : `${progress.xp}/100 EXP`}　{notice}
            </strong>
            <PixiuPractice value={pixiu} onEarn={practice} />
          </div>
        ) : (
          <FeedPanel pet={pet} total={total} wallet={wallet} onFeed={feed}>
            <Button size="2" color="gray" variant="soft" onClick={() => setWallet(restockWallet)}>模拟补给</Button>
          </FeedPanel>
        )}
      </AppDialog>
      <SpiritStory
        key={id} pet={pet} open={drawer === 'story'} returnFocusRef={storyButton}
        onOpenChange={open => setDrawer(open ? 'story' : null)}
      />
    </PageShell>
  )
}
