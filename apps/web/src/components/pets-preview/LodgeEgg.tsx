import { useFrame } from '@react-three/fiber'
import { useRef, type RefObject } from 'react'
import { MathUtils, type Group } from 'three'
import { CloudCradle } from './CloudCradle'
import { EggWhisper } from './EggWhisper'
import { WishingEgg } from './WishingEgg'
import type { DragonFamily } from './dragonDesign'
import type { EggCare } from './useEggCare'

// In the flower bed's frame, the cradle sits beside the door, behind the
// berry dish. Keep the same egg mounted from the first bloom to touchdown.
const nestX = 0.78
const nestZ = -0.74
const { smootherstep, lerp } = MathUtils

export function LodgeEgg({ care, family, actor, spell, inGarden }: {
  care: EggCare; family: DragonFamily; actor: RefObject<Group | null>
  spell?: RefObject<number>; inGarden: boolean
}) {
  const egg = useRef<Group>(null)
  const cradle = useRef<Group>(null)
  const reply = care.motion?.kind === 'reply' ? care.motion.time : undefined
  const transfer = care.motion?.kind === 'carry' ? care.motion.time : undefined
  useFrame(() => {
    const group = egg.current
    if (!group) return
    care.advance()
    const rise = spell ? smootherstep(spell.current, 1.32, 2.34) : 1
    const t = transfer?.current ?? 0
    const travel = inGarden ? smootherstep(t, 0.17, 1.93) : 1
    const lift = smootherstep(t, 0, 0.84) * (1 - smootherstep(t, 1, 1.94))
    const sway = Math.sin(Math.PI * travel)
    const bounce = 0.055 * Math.sin(Math.PI * smootherstep(t, 1.93, 2.28))
    group.visible = rise > 0
    group.scale.setScalar(rise * (1 + 0.09 * Math.sin(Math.PI * rise)))
    group.position.set(
      nestX * travel - 0.34 * Math.sin(2 * Math.PI * travel),
      0.14 * Math.sin(Math.PI * rise) + 0.11 * travel + 0.84 * lift + bounce,
      lerp(-0.15, nestZ, travel) + 0.48 * sway,
    )
    group.rotation.set(0, -0.62 * (1 - rise) + 0.32 * sway, 0.12 * Math.sin(2 * Math.PI * travel))
    if (cradle.current) {
      const grow = inGarden ? smootherstep(t, 0.45, 1.22) : 1
      cradle.current.scale.setScalar(grow * (1 + 0.1 * Math.sin(Math.PI * grow)))
    }
  })

  return (
    <>
      {(transfer || !inGarden) && (
        <group ref={cradle} position={[nestX, 0, nestZ]}><CloudCradle /></group>
      )}
      <group ref={egg}>
        <WishingEgg reply={reply} family={family} />
        {reply && <EggWhisper actor={actor} family={family} time={reply} />}
        <group ref={care.target.group} position={[0, 0.59, 0.04]}>
          <mesh scale={[0.42, 0.51, 0.39]}>
            <sphereGeometry args={[1, 16, 12]} />
            <meshBasicMaterial visible={false} />
          </mesh>
        </group>
      </group>
    </>
  )
}
