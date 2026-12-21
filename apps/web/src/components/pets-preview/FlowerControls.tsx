import { Check, RotateCw, Star, Undo2, Volume2 } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { DragonFamily } from './dragonDesign'
import { fireflies } from './FireflyFlight'
import type { FlowerCode } from './useFlowerCode'
import type { EggCare } from './useEggCare'

export function eggHint(care: EggCare, family: DragonFamily, inGarden: boolean) {
  if (care.action === 'listen') return '嘘，听听蛋壳里面的声音…'
  if (care.action === 'warm') return family === 'sky'
    ? '咚、咚！天空龙扇来一阵暖风，龙蛋轻轻摇了摇。'
    : '咚、咚！星愿龙低下头，蛋壳上的星星也亮了。'
  if (care.action === 'carry') return '小龙托起软软的云团，把龙蛋送进云朵窝。'
  if (!inGarden) return '星纹龙蛋在云朵窝里安家啦！点点金星，跟它说声你好。'
  if (care.answered) return '它听见你啦！带它回龙舍的云朵窝吧。'
  return '星纹龙蛋轻轻摇了一下！点点蛋壳上的金星，跟它打个招呼吧。'
}

export function EggButton({ care }: { care: EggCare }) {
  return (
    <Button type="button" size="3" color="amber" disabled={!care.canTap} onClick={care.target.activate}>
      <Star size={16} fill="#FFF6CE" />{care.busy ? '听回应…' : care.answered ? '再敲一次' : '轻敲星纹'}
    </Button>
  )
}

export function SoundButton({ code }: { code: FlowerCode }) {
  return (
    <Button type="button" size="3" variant="ghost" color="blue" aria-pressed={code.sound} onClick={code.toggleSound}>
      <Volume2 size={16} />{code.sound ? '声音开' : '声音关'}
    </Button>
  )
}

function hint(code: FlowerCode, family: DragonFamily, care: EggCare) {
  if (code.phase === 'egg') return eggHint(care, family, true)
  if (code.phase === 'spell') return family === 'sky'
    ? '天空龙扇起了云风，花丛里有东西在动！'
    : '星愿龙唤来了星光，花丛里有东西在动！'
  if (code.phase === 'watch') return code.note === null
    ? '记住花儿亮起的顺序。'
    : fireflies[code.note].name + '的花亮了！'
  if (code.missed) return code.progress
    ? '前面点对的花还亮着。再试一朵，或者再看一次吧。'
    : '换一朵试试吧。忘了顺序可以再看一次。'
  if (!code.progress) return '轮到你啦！按刚才的顺序点花，告诉小龙暗号。'
  return code.progress === 1 ? '第一声对啦！接着是哪朵花？' : '还差最后一声！'
}

export function FlowerControls({ code, family, care }: { code: FlowerCode; family: DragonFamily; care: EggCare }) {
  const listening = code.phase === 'watch' || code.phase === 'play'
  const egg = code.phase === 'egg'
  const carrying = care.action === 'carry'
  return (
    <div className="flex flex-wrap items-center gap-3 p-3 sm:px-5">
      <p role="status" aria-atomic="true" className="min-h-10 basis-full text-sm font-bold text-sky-900 sm:min-h-5">
        {hint(code, family, care)}
      </p>
      {listening && (
        <div role="group" aria-label="风铃花，从左到右" className="flex flex-wrap gap-2">
          {fireflies.map(({ name }, i) => {
            const answered = code.answered.includes(i)
            return (
              <Button key={name} type="button" size="3" variant={code.note === i ? 'solid' : 'soft'}
                color={i === 0 ? 'amber' : i === 1 ? 'pink' : 'teal'} aria-disabled={code.phase !== 'play'}
                aria-label={name + '的花' + (answered ? '，已点对' : '')} onClick={code.targets[i].activate}>
                {answered ? <Check size={16} /> : <Star size={16} fill={code.note === i ? 'currentColor' : 'none'} />}
                {name}
              </Button>
            )
          })}
        </div>
      )}
      <div className="ml-auto flex flex-wrap justify-end gap-2">
        {(listening || (egg && !carrying)) && <SoundButton code={code} />}
        {egg && !carrying && <EggButton care={care} />}
        {code.phase !== 'spell' && !carrying && (
          <Button type="button" size="3" variant="soft" color="blue" disabled={code.phase === 'watch' || care.busy} onClick={code.watch}>
            <RotateCw size={16} />{egg ? '再玩暗号' : '再看一次'}
          </Button>
        )}
        {egg && care.answered && !carrying ? (
          <Button type="button" size="3" color="blue" disabled={care.busy} onClick={care.carry}>
            <Undo2 size={16} />带蛋回家
          </Button>
        ) : (
          <Button type="button" size="3" color="blue" onClick={care.leave}>
            <Undo2 size={16} />{carrying ? '直接安放' : '回龙舍'}
          </Button>
        )}
      </div>
    </div>
  )
}
