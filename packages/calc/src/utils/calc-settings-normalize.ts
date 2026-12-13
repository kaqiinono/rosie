import type { BlockSel, MixedOp } from '@rosie/core'
import { isReorderSkeleton } from './calc-reorder'

export type StoredCalcSources = {
  selected_blocks: (string | BlockSel)[] | null
  mixed_ops: Partial<MixedOp>[] | null
}

export function storedCalcSources(row: StoredCalcSources) {
  const selectedBlocks: BlockSel[] = (row.selected_blocks ?? ['add:10']).map(v =>
    typeof v === 'string' ? { id: v, count: 100, seconds: 0 } :
      { id: v.id, count: v.count ?? 100, seconds: v.seconds ?? 0 })
  const mixedOps = (row.mixed_ops ?? []).map((v): MixedOp => ({
    id: v.id ?? crypto.randomUUID(),
    skeleton: v.skeleton!,
    blockIds: v.skeleton && isReorderSkeleton(v.skeleton) ? [] : v.blockIds ?? [],
    ...(v.skeleton === 'as_reorder' ? { reorderLimit: v.reorderLimit ?? 100 } : {}),
    enabled: v.enabled ?? true,
    label: v.label,
    count: v.count ?? 20,
    seconds: v.seconds ?? 0,
  }))
  return { selectedBlocks, mixedOps }
}

const LEGACY_MUL_2D1D = 'mul:2d1d'
const MUL_NC = 'mul:2d1d-nc'
const MUL_C = 'mul:2d1d-c'

function normalizeBlockIds(ids: string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()

  const push = (id: string) => {
    if (seen.has(id)) return
    seen.add(id)
    out.push(id)
  }

  for (const id of ids) {
    if (id !== LEGACY_MUL_2D1D) {
      push(id)
      continue
    }
    push(MUL_NC)
    push(MUL_C)
  }
  return out
}

export function normalizeSelectedBlocks(blocks: BlockSel[]): BlockSel[] {
  const out: BlockSel[] = []
  const seen = new Set<string>()

  const push = (b: BlockSel) => {
    if (seen.has(b.id)) return
    seen.add(b.id)
    out.push(b)
  }

  for (const b of blocks) {
    if (b.id !== LEGACY_MUL_2D1D) {
      push(b)
      continue
    }
    push({ id: MUL_NC, count: b.count, seconds: b.seconds })
    push({ id: MUL_C, count: b.count, seconds: b.seconds })
  }
  return out
}

export function normalizeMixedOps(ops: MixedOp[]): MixedOp[] {
  return ops.map((op) => ({ ...op, blockIds: normalizeBlockIds(op.blockIds) }))
}
