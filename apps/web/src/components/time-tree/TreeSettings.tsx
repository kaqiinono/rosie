'use client'

import { useState } from 'react'
import { StickerCard } from '@rosie/ui'
import { Button, Flex, Tabs, Text, TextField } from '@rosie/ui/themes'
import { CORE_SUBJECTS, SUBJECTS } from '@/components/tree-demo/garden/model'
import {
  decorationOffers,
  decorationPriceTiers,
  defaultDecorationPrices,
  maxDecorationBasePrice,
} from '@/lib/time-tree/decorations'
import { tomatoPrices } from '@/lib/time-tree/rewards'
import { lifeWishThreshold, type Rules } from '@/lib/time-tree/types'
import { TreeWait } from './StepPanel'
import { useTimeTree, type TreeController } from './useTimeTree'
import SettingsPageShell from '@/components/settings/SettingsPageShell'

function PriceField({
  label,
  current,
  value,
  onChange,
  unit = '颗番茄',
  max = Number.MAX_SAFE_INTEGER,
}: {
  label: string
  current: number
  value: number
  onChange: (value: number) => void
  unit?: string
  max?: number
}) {
  return (
    <label className="grid gap-1.5 text-sm font-semibold">
      <span>
        {label}{' '}
        <small className="text-text-secondary">
          · 当前 {current} {unit}
        </small>
      </span>
      <TextField.Root
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        step={1}
        value={value || ''}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  )
}

const priceTiers = Object.keys(decorationPriceTiers) as (keyof typeof decorationPriceTiers)[]

function Form({ api, initial }: { api: TreeController; initial: Rules }) {
  const [rules, setRules] = useState(() => ({
    ...initial,
    wishLife: lifeWishThreshold(initial),
    tomatoPrices: tomatoPrices(initial),
    decorationPrices: { ...defaultDecorationPrices, ...initial.decorationPrices },
  }))
  const [pin, setPin] = useState('')
  const [notice, setNotice] = useState('')
  const labels = {
    chinese: '语文每果花数',
    math: '数学每果花数',
    english: '英语每果花数',
    wish: '换心愿或换元素礼包所需红、黄、蓝宝石（每色）',
  }
  const currentPrices = tomatoPrices(api.tree!.rules)
  const currentDecorationPrices = {
    ...defaultDecorationPrices,
    ...api.tree!.rules.decorationPrices,
  }
  return (
    <div className="grid gap-4">
      <StickerCard tone="mint" elevation="sm" size="sm">
        <Text size="2">修改从明天起生效，已结的果实与余花保留。</Text>
      </StickerCard>
      <StickerCard elevation="sm">
        <fieldset>
          <Text asChild size="3" weight="bold">
            <legend>果实与心愿兑换</legend>
          </Text>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {(Object.keys(labels) as (keyof typeof labels)[]).map((k) => (
              <label key={k} className="grid gap-1.5 text-sm font-semibold">
                <span>
                  {labels[k]}{' '}
                  <small className="text-text-secondary">· 当前 {api.tree!.rules[k]}</small>
                </span>
                <TextField.Root
                  type="number"
                  min={1}
                  max={20}
                  value={rules[k]}
                  onChange={(e) => setRules({ ...rules, [k]: Number(e.target.value) })}
                />
              </label>
            ))}
            <label className="grid gap-1.5 text-sm font-semibold">
              <span>
                换心愿或换元素礼包所需绿松石{' '}
                <small className="text-text-secondary">
                  · 当前 {lifeWishThreshold(api.tree!.rules)} 颗
                </small>
              </span>
              <TextField.Root
                type="number"
                inputMode="numeric"
                min={1}
                max={Number.MAX_SAFE_INTEGER}
                step={1}
                value={rules.wishLife || ''}
                onChange={(event) =>
                  setRules((previous) => ({ ...previous, wishLife: Number(event.target.value) }))
                }
              />
            </label>
          </div>
        </fieldset>
      </StickerCard>
      <StickerCard elevation="sm">
        <fieldset>
          <Text asChild size="3" weight="bold">
            <legend>番茄兑换</legend>
          </Text>
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {CORE_SUBJECTS.map((color) => (
              <PriceField
                key={color}
                label={`兑换 1 颗${SUBJECTS[color].stone}`}
                current={currentPrices.gems[color]}
                value={rules.tomatoPrices.gems[color]}
                onChange={(value) =>
                  setRules((previous) => ({
                    ...previous,
                    tomatoPrices: {
                      ...previous.tomatoPrices,
                      gems: { ...previous.tomatoPrices.gems, [color]: value },
                    },
                  }))
                }
              />
            ))}
            <PriceField
              label="抽 1 次盲盒"
              current={currentPrices.box}
              value={rules.tomatoPrices.box}
              onChange={(value) =>
                setRules((previous) => ({
                  ...previous,
                  tomatoPrices: { ...previous.tomatoPrices, box: value },
                }))
              }
            />
          </div>
        </fieldset>
      </StickerCard>
      <StickerCard elevation="sm">
        <fieldset>
          <Text asChild size="3" weight="bold">
            <legend>摆件兑换</legend>
          </Text>
          <Text as="p" size="2" color="gray" className="mt-1">
            设置首次兑换 7 天的价格。14 天为 1.5 倍，30 天为 2.5
            倍，续期按所选档位半价。两种资源分别向上取整。
          </Text>
          <Tabs.Root defaultValue="plant" className="mt-2">
            <Tabs.List size="1" aria-label="摆件价格类别" className="flex flex-wrap">
              {priceTiers.map((tier) => (
                <Tabs.Trigger key={tier} value={tier}>
                  {decorationPriceTiers[tier].label}
                </Tabs.Trigger>
              ))}
            </Tabs.List>
            {priceTiers.map((tier) => (
              <Tabs.Content key={tier} value={tier}>
                <div className="mt-3 grid gap-3">
                  {decorationOffers
                    .filter((offer) => offer.tier === tier)
                    .map(({ id, name }) => (
                      <fieldset key={id} className="min-w-0">
                        <Text asChild size="2" weight="bold">
                          <legend>{name}</legend>
                        </Text>
                        <div className="mt-1 grid gap-2 sm:grid-cols-2">
                          {(['sun', 'water'] as const).map((resource) => (
                            <PriceField
                              key={resource}
                              label={resource === 'sun' ? '阳光基价' : '水滴基价'}
                              unit={resource === 'sun' ? '点' : '滴'}
                              max={maxDecorationBasePrice}
                              current={currentDecorationPrices[id][resource]}
                              value={rules.decorationPrices[id][resource]}
                              onChange={(value) =>
                                setRules((previous) => ({
                                  ...previous,
                                  decorationPrices: {
                                    ...previous.decorationPrices,
                                    [id]: { ...previous.decorationPrices[id], [resource]: value },
                                  },
                                }))
                              }
                            />
                          ))}
                        </div>
                      </fieldset>
                    ))}
                </div>
              </Tabs.Content>
            ))}
          </Tabs.Root>
        </fieldset>
      </StickerCard>
      <StickerCard elevation="sm">
        <Flex direction="column" gap="3">
          <label className="grid gap-1.5 text-sm font-semibold">
            家长密码
            <TextField.Root
              type="password"
              value={pin}
              maxLength={6}
              inputMode="numeric"
              onChange={(e) => setPin(e.target.value)}
            />
          </label>
          <Button
            loading={api.busy}
            disabled={pin.length !== 6}
            onClick={async () => {
              const tree = await api.run({ kind: 'settings', rules, pin })
              if (tree) {
                setNotice('已保存，将于 ' + tree.upcoming?.day + ' 生效。')
                setPin('')
              }
            }}
          >
            保存设置
          </Button>
          <Text role="status">
            {api.message ||
              notice ||
              (api.tree?.upcoming ? api.tree.upcoming.day + ' 起使用新设置' : '')}
          </Text>
        </Flex>
      </StickerCard>
    </div>
  )
}
export default function TreeSettings() {
  const api = useTimeTree()
  return (
    <SettingsPageShell
      artwork="tree"
      title="生命树设置"
      backHref="/setting"
      backLabel="返回个人配置"
      width="narrow"
      showAccount
    >
      {api.tree ? (
        <Form key={api.user?.id} api={api} initial={api.tree.upcoming?.rules ?? api.tree.rules} />
      ) : (
        <TreeWait api={api} />
      )}
    </SettingsPageShell>
  )
}
