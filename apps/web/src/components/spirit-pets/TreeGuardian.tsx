'use client'

import { TreeSpirit } from '@rosie/spirit-pets/SpiritSprite'
import { useSpiritPets } from '@/hooks/useSpiritPets'
import { profileFor } from './personal'

export function TreeGuardian() {
  const { state } = useSpiritPets()
  const id = state?.guardian
  if (!id) return null
  const { nick, profile, stage, progress } = profileFor(state,id)
  if (!profile || !progress.full) return null
  return <TreeSpirit id={id} stage={stage} outfit={profile.outfit}
    x={195} y={448} size={114} alt={nick + '正在守护生命树'} />
}
