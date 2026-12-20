import { useFrame } from '@react-three/fiber'
import { createRef, useMemo, useRef, type RefObject } from 'react'
import { MathUtils, type Group } from 'three'
import { BellFlower } from './BellFlower'
import { FlowerMagic } from './FlowerMagic'
import type { DragonFamily } from './dragonDesign'
import { spellDuration } from './dragonFlowerSpell'
import { fireflies } from './FireflyFlight'
import type { FlowerCode } from './useFlowerCode'

export function BellGarden({ code, family, actor, transfer }: {
  code: FlowerCode; family: DragonFamily; actor: RefObject<Group | null>; transfer?: RefObject<number>
}) {
  const flowers = useMemo(() => fireflies.map(() => createRef<Group>()), [])
  const age = useRef(0)
  const opening = code.phase === 'spell' || code.phase === 'egg'

  useFrame((_, delta) => {
    code.advance(delta)
    age.current += Math.min(delta, 0.067)
    const t = code.spell?.current ?? (code.phase === 'egg' ? spellDuration : 0)
    const part = MathUtils.smootherstep(t, 0.68, 1.68)
    const fold = transfer ? MathUtils.smootherstep(transfer.current, 0.25, 1.12) : 0
    for (const [i, flower] of flowers.entries()) {
      const plant = flower.current
      if (!plant) continue
      const side = i - 1
      const grow = MathUtils.smootherstep(age.current - 0.1 * i, 0, 0.42)
      // The centre bell bows forward, leaving the star on the egg in view.
      plant.position.set(side * (0.82 - 0.08 * part), 0, side ? 0.05 : 0.19 + 0.39 * part)
      plant.rotation.set(side ? 0 : part * 0.38, -side * 0.11, -side * 0.14 * part)
      plant.scale.setScalar(grow * (1 - fold) * (1.05 - (side ? 0.27 : 0.53) * part))
    }
  })

  return (
    <>
      {flowers.map((flower, i) => (
        <group ref={flower} key={i}>
          <BellFlower index={i} ringing={code.note === i} answered={!opening && code.answered.includes(i)}
            bloom={opening} spell={code.spell} />
          <group ref={code.targets[i].group} position={[0, 0.5, 0.045]}>
            <mesh scale={[0.39, 0.49, 0.31]}>
              <sphereGeometry args={[1, 12, 8]} />
              <meshBasicMaterial visible={false} />
            </mesh>
          </group>
        </group>
      ))}
      {code.spell && <FlowerMagic family={family} time={code.spell} actor={actor} />}
    </>
  )
}
