'use client'

import type { ReactNode } from 'react'
import { AppDialog, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Flex, Heading, Tabs, Text } from '@rosie/ui/themes'
import { formatYuan, starBalanceValueYuan } from '@rosie/rewards'
import { CORE_SUBJECTS, flowersForMinutes, SUBJECTS } from '@/components/tree-demo/garden/model'
import { gemExchangeCost, gemRewardPayout, wishBudgetYuan } from '@/lib/time-tree/gemExchange'
import { playRewardMs } from '@/lib/time-tree/playTime'
import { blindBoxChances, homeworkTomatoReward, tomatoPrices } from '@/lib/time-tree/rewards'
import { defaultRules, shift, SUN_MAGIC_COST, type TreeData } from '@/lib/time-tree/types'

const chapters = [
  ['board', '做作业'],
  ['timer', '记时间'],
  ['harvest', '怎样收获'],
  ['treasure', '宝石盲盒'],
] as const

const stoneSubjects = [...CORE_SUBJECTS, 'life'] as const
const stoneColors = { chinese: 'red', math: 'amber', english: 'blue', life: 'green' } as const
const flowerBands = [['10 分钟以内', 10], ['11–20 分钟', 20], ['21–40 分钟', 40], ['41–60 分钟', 60]] as const
const rewardValue = formatYuan(starBalanceValueYuan('yellow', gemRewardPayout.calc) +
  starBalanceValueYuan('blue', gemRewardPayout.math) + starBalanceValueYuan('red', gemRewardPayout.english))

function KeyPoint({ children }: { children: ReactNode }) {
  return <mark className="rounded bg-[var(--amber-4)] px-1 font-bold text-[var(--amber-12)]">{children}</mark>
}

function GuideSection({ title, children }: { title: string; children: ReactNode }) {
  return <section className="grid gap-2">
    <Heading as="h3" size="3">{title}</Heading>
    {children}
  </section>
}

function ChapterTip({ children }: { children: ReactNode }) {
  return <StickerCard tone="accent" variant="soft" size="sm">
    <Text as="p" size="3" weight="bold">{children}</Text>
  </StickerCard>
}

function rewardDuration(plannedMinutes: number, actualMinutes: number) {
  const seconds = Math.floor(playRewardMs(plannedMinutes, actualMinutes * 60_000) / 1000)
  const minutes = Math.floor(seconds / 60)
  return seconds % 60 ? `${minutes} 分 ${seconds % 60} 秒` : `${minutes} 分钟`
}

function BoardChapter() {
  return <Flex direction="column" gap="4">
    <ChapterTip>先看今天，再做快截止的作业。</ChapterTip>
    <GuideSection title="今天怎么做">
      <Text as="p"><KeyPoint>日视图</KeyPoint>看选中那天的作业。<KeyPoint>周视图</KeyPoint>看整周，三周全景看接下来有哪些事。格子里的「20m」表示那天计划做 20 分钟。</Text>
      <Text as="p">先把 <KeyPoint>P0、P1 必做</KeyPoint>完成，再看其他任务。只在工作日做的作业，排期会跳过周末。</Text>
      <Text as="p">格子左侧的色条表示学科。琥珀色虚线表示待补做，珊瑚红实线表示已过原截止日。鼠标停在格子的题量上，或点开详情，就能看到逾期天数和原截止日。做完后会盖上绿色印章。</Text>
      <Text as="p">「负荷」超过 100% 表示预计要做的作业超过当天的空余时间。点作业行的<KeyPoint>顺延到今天</KeyPoint>，会把这项作业之前没做完的部分集中到今天。点格子里的<KeyPoint>顺延到下一天</KeyPoint>，只移动这一格剩下的内容。只在工作日做的作业会跳过周末。</Text>
      <Text as="p">顺延保存后，可以在当前看板的工具栏点「撤销」恢复上一步。刷新页面会清空撤销记录。</Text>
    </GuideSection>
    <GuideSection title="做完记得打卡">
      <Text as="p"><KeyPoint>日视图点进度条</KeyPoint>记下对应计划量，点任务名字打开详情。周视图点格子看详情，点格里的勾可以直接记完成。</Text>
      <Text as="p">一份作业分几天时，可以按题、句、词、次数或分钟记进度。想攒计时奖励，就在做之前打开详情按<KeyPoint>开始</KeyPoint>，做完及时结束计时。</Text>
    </GuideSection>
  </Flex>
}

function TimerChapter() {
  return <Flex direction="column" gap="4">
    <ChapterTip>准备好再点「开始」，做完就点「做完啦」。</ChapterTip>
    <GuideSection title="小种子长成番茄">
      <Text as="p">番茄钟里的<KeyPoint>小种子</KeyPoint>会冒芽、开花、长出青番茄，最后熟透。预计每 <KeyPoint>5 分钟一轮</KeyPoint>，最后不足 5 分钟也算一轮，整份完成时收番茄。</Text>
      <Text as="p">计划 20 分钟的作业有 <KeyPoint>{homeworkTomatoReward(20, false)} 轮</KeyPoint>。实际做满 10 分钟，而且不到 20 分钟就完成整份，可以收 <KeyPoint>{homeworkTomatoReward(20, true)} 颗番茄</KeyPoint>。周期作业在截止日之前做完整份，也可以获得双倍。</Text>
    </GuideSection>
    <GuideSection title="怎样攒玩耍时间">
      <Text as="p">完成奖励是<KeyPoint>计划时长 ÷ 12</KeyPoint>。计时还能加上<KeyPoint>有效用时 ÷ 12</KeyPoint>，有效用时最多算到计划时长。</Text>
      <StickerCard size="sm" tone="sky" variant="soft">
        <Flex direction="column" gap="1">
          <Text weight="bold">同一份计划 60 分钟的作业</Text>
          <Text>忘记计时也能攒 <KeyPoint>{rewardDuration(60, 0)}</KeyPoint></Text>
          <Text>计时 30 分钟能攒 <KeyPoint>{rewardDuration(60, 30)}</KeyPoint></Text>
          <Text>计时 60 分钟能攒 <KeyPoint>{rewardDuration(60, 60)}</KeyPoint></Text>
        </Flex>
      </StickerCard>
      <Text as="p">点<KeyPoint>玩耍泡泡</KeyPoint>每次加 5 分钟，加到余额为止。想把剩下的时间留到下次，离开前记得暂停。</Text>
    </GuideSection>
  </Flex>
}

function HarvestChapter({ tree }: { tree: TreeData | null }) {
  const rules = tree?.rules ?? defaultRules

  return <Flex direction="column" gap="4">
    <ChapterTip>点今天的叶片，看看还有哪项作业能帮花花结果。</ChapterTip>
    <GuideSection title="叶片、花苞和花花">
      <Text as="p">一片<KeyPoint>叶片</KeyPoint>代表一天。点日期牌能看当天的作业。花苞代表待做任务，完成作业就会开花。补做也能收获，可到<KeyPoint>枯萎箱</KeyPoint>找之前没做完的作业。</Text>
      <Text as="p">普通学科作业按每段计划用时开花。分次作业可在做完一部分后收花、保存进度。</Text>
      <Flex wrap="wrap" gap="2">
        {flowerBands.map(([label, minutes]) => (
          <Badge key={label} color="pink" variant="soft">{label} · {flowersForMinutes('chinese', minutes)} 朵</Badge>
        ))}
      </Flex>
    </GuideSection>
    <GuideSection title="花花怎么变成苹果">
      <Text as="p">做完那片叶子上的<KeyPoint>固定学科作业</KeyPoint>，花花就能结苹果，还能收一颗<KeyPoint>彩虹果</KeyPoint>。花没攒够时，余花会继续留着。</Text>
      <Flex wrap="wrap" gap="2">
        {CORE_SUBJECTS.map(subject => <Badge key={subject} color={stoneColors[subject]} variant="soft">
          {SUBJECTS[subject].label} {rules[subject]} 朵花结 1 个苹果
        </Badge>)}
      </Flex>
      <Text as="p" size="2" color="gray">{tree ? '上面是你现在的结苹果门槛。' : '上面是默认的结苹果门槛。'}完成一项生活习惯也能结一个绿苹果。</Text>
    </GuideSection>
    <GuideSection title="阳光和水滴怎么用">
      <Text as="p">做完作业时，通常每朵花给<KeyPoint>1 点阳光</KeyPoint>，每个完成步骤给<KeyPoint>1 滴水</KeyPoint>，当天完成第 3 个步骤会多给 1 滴。计时后提前完成普通作业，阳光和水滴可以翻倍。</Text>
      <Text as="p">点花花可用<KeyPoint>1 滴水</KeyPoint>让它长一级。攒到<KeyPoint>{SUN_MAGIC_COST} 点阳光</KeyPoint>可以施展魔法，让树上能催开的花一起长一级。阳光和水滴也能在<KeyPoint>装饰册</KeyPoint>换摆件。</Text>
      <Text as="p">做完今天的固定必做任务，还能额外得到<KeyPoint>2 滴水</KeyPoint>，一天领一次。</Text>
    </GuideSection>
  </Flex>
}

function TreasureChapter({ tree }: { tree: TreeData | null }) {
  const rules = tree?.rules ?? defaultRules
  const cost = gemExchangeCost(rules)
  const prices = tomatoPrices(rules)
  const chances = tree ? blindBoxChances(tree) : null
  const wishDate = tree?.exchanges.at(-1)
  const nextWish = wishDate ? shift(wishDate, 7) : null

  return <Flex direction="column" gap="4">
    <ChapterTip>树上的果子记得摘，看看还差哪种宝石。</ChapterTip>
    <GuideSection title="每种宝石还差几颗">
      <Text as="p">摘下同色苹果得一颗宝石。摘<KeyPoint>彩虹果</KeyPoint>可以挑红、黄、蓝任意一种。{tree ? '这是你现在的宝石进度。' : '这是默认兑换门槛。'}</Text>
      <dl className="grid gap-2">
        {stoneSubjects.map(subject => {
          const target = subject === 'life' ? cost.life : cost.academic
          const current = tree?.stones[subject]
          const missing = current === undefined ? undefined : Math.max(0, target - current)
          return <div key={subject} className="flex flex-wrap items-center justify-between gap-1">
            <dt><Badge color={stoneColors[subject]} variant="soft">{SUBJECTS[subject].label} · {SUBJECTS[subject].stone}</Badge></dt>
            <dd>{missing === undefined ? `需要 ${target} 颗` : <>{current} / {target} 颗 · <KeyPoint>{missing ? `还差 ${missing} 颗` : '已集齐'}</KeyPoint></>}</dd>
          </div>
        })}
      </dl>
      <Text as="p">番茄也能换学科宝石。当前每颗红、黄、蓝宝石需要<KeyPoint>{prices.gems.chinese}、{prices.gems.math}、{prices.gems.english} 颗番茄</KeyPoint>。</Text>
    </GuideSection>
    <GuideSection title="宝石可以换什么">
      <Text as="p">点<KeyPoint>礼盒</KeyPoint>直接换心愿，可以买一件不超过<KeyPoint>{wishBudgetYuan} 元</KeyPoint>的小物件。每次心愿至少隔 7 天。{tree && nextWish && nextWish > tree.today ? `下次可换日期是 ${nextWish}。` : ''}</Text>
      <Text as="p">点<KeyPoint>钱包</KeyPoint>先预览。同一套宝石可换 <KeyPoint>{gemRewardPayout.calc} 颗星星、{gemRewardPayout.math} 个太阳、{gemRewardPayout.english} 个月亮</KeyPoint>，面值 {rewardValue}。点确认才兑换。</Text>
    </GuideSection>
    <GuideSection title="怎样抽盲盒">
      <Text as="p">做完一片叶子的固定学科作业可以收彩虹果，每攒 <KeyPoint>12 个学科苹果</KeyPoint>也会出现彩虹果。摘下彩虹果时，如果距上次领普通盲盒已满 7 天，就能拿到普通抽奖机会。</Text>
      <Text as="p">用完普通机会后，可以用<KeyPoint>{prices.box} 颗番茄抽一次</KeyPoint>。抽到奖品记得点「收下奖励」。</Text>
      {chances && <Text as="p" weight="bold">{tree?.prize ? '还有一份奖品等你收下。' : <>现在可抽 <KeyPoint>{chances.total} 次</KeyPoint>。</>}</Text>}
    </GuideSection>
  </Flex>
}

export default function HomeworkFieldGuide({ initialChapter, tree }: {
  initialChapter: 'board' | 'harvest'
  tree: TreeData | null
}) {
  return <AppDialog title="武功秘籍" icon={<LearningIcon name="focus" size={24} />} size="form" trigger={
    <Button type="button" size="2" color="amber" variant="soft" aria-label="武功秘籍" title="武功秘籍" className="shrink-0">
      <LearningIcon name="focus" size={20} />
      <span className="hidden min-[375px]:inline sm:hidden">秘籍</span>
      <span className="hidden sm:inline">武功秘籍</span>
    </Button>
  }>
    <Tabs.Root defaultValue={initialChapter}>
      <Tabs.List size={{ initial: '1', sm: '2' }} aria-label="秘籍章节"
        className="sticky top-0 z-10 bg-[var(--color-panel-solid)]">
        {chapters.map(([value, label]) => <Tabs.Trigger key={value} value={value}
          className="min-w-0 flex-1 px-1">{label}</Tabs.Trigger>)}
      </Tabs.List>
      <Tabs.Content value="board" className="pt-4"><BoardChapter /></Tabs.Content>
      <Tabs.Content value="timer" className="pt-4"><TimerChapter /></Tabs.Content>
      <Tabs.Content value="harvest" className="pt-4"><HarvestChapter tree={tree} /></Tabs.Content>
      <Tabs.Content value="treasure" className="pt-4"><TreasureChapter tree={tree} /></Tabs.Content>
    </Tabs.Root>
  </AppDialog>
}
