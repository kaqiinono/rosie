'use client'

import Image from 'next/image'
import { useState } from 'react'
import { Button, Switch } from '@rosie/ui/themes'
import { homeIllustrations } from '../home/homeIllustrations'
import TreeScene from '../tree-demo/garden/TreeScene'
import { buildRegions } from '../tree-demo/garden/layout'
import type { GardenState } from '../tree-demo/garden/model'
import { SpiritSprite, TreeSpirit, type Outfit, type Spirit, type Stage } from '@rosie/spirit-pets'

// 纯预览数据，不挂载 LiveTree 的账号、互动和奖励逻辑。
const tree: GardenState = {
  today: '2026-01-01',
  buds: [],
  flowers: [],
  apples: [],
  stones: { chinese: 0, math: 0, english: 0, life: 0 },
  stoneTotal: 0,
  remainder: { chinese: 0, math: 0, english: 0 },
  pity: 0,
  rings: 0,
  aliveHistory: [],
  sun: 0,
  water: 0,
  streak: 0,
  lastPopDay: null,
  afterSchool: false,
  bubbles: [],
  bubbleSlots: {},
  popsToday: 0,
  goalGiven: false,
  lastPopAt: 0,
  combo: 0,
  exchanges: 0,
  totalPops: 0,
  settings: { k: 5, n: 3 },
  diary: [],
}
const regions = buildRegions(tree)
const choices = ['生命树', '首页', '夜色', '白底'] as const
const colors = ['bg-emerald-100', 'bg-amber-100', 'bg-slate-900', 'bg-white']
export function SpiritPlacement({
  pet,
  stage,
  outfit,
  suspended,
}: {
  pet: Spirit
  stage: Stage
  outfit?: Outfit
  suspended: boolean
}) {
  const [index, select] = useState(0)
  const [still, setStill] = useState(false)
  const pose = {
    id: pet.id,
    outfit,
    stage,
    paused: suspended || still,
    alt: pet.name + ' · ' + pet.stages[stage - 1].name,
  }
  return (
    <>
      <div
        className={
          'relative flex aspect-[16/9] min-h-60 w-full items-center justify-center overflow-hidden ' +
          colors[index]
        }
      >
        {index === 0 ? (
          <div className="absolute inset-0 p-2">
            <TreeScene
              state={tree}
              regions={regions}
              fresh={{}}
              hidden={new Set()}
              onItem={() => {}}
              decorations={<TreeSpirit {...pose} x={138} y={406} size={164} />}
            />
          </div>
        ) : index === 1 ? (
          <div className="flex w-full items-end justify-center gap-1 px-4">
            <div className="mb-3 w-[42%] text-center">
              <p className="mb-1 text-base font-extrabold text-amber-950 sm:text-xl">
                今天和{pet.nick}一起学
              </p>
              <SpiritSprite {...pose} size={154} />
            </div>
            <Image
              src={homeIllustrations.mascot}
              unoptimized
              width={504}
              height={420}
              alt="布布"
              className="h-auto w-[48%] max-w-72 object-contain"
            />
          </div>
        ) : (
          <div className="w-[54%] max-w-72 text-center">
            <SpiritSprite {...pose} size={288} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 p-3">
        {choices.map((label, i) => (
          <Button
            size="2"
            key={label}
            aria-pressed={index === i}
            onClick={() => select(i)}
            variant={index === i ? 'solid' : 'soft'}
          >
            {label}
          </Button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm font-bold">
          <Switch size="2" checked={still} onCheckedChange={setStill} />
          静态
        </label>
      </div>
    </>
  )
}
