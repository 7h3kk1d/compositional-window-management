import type { Container, NodeId, Slot, SlotId, SlotMeta } from './types'

/** What is being dropped: a placement of `nodeId`, currently slot `slotId` of `fromId`. */
export interface Dropped {
  fromId: NodeId
  slotId: SlotId
  nodeId: NodeId
}

export interface Projection {
  /** The target's slots as they would be after the drop. */
  slots: Slot[]
  /** Where the dropped placement sits among them. */
  at: number
}

/** Id given to the not-yet-created slot in a projection. */
export const PROJECTED_SLOT = '~projected'

/**
 * The target container's slots after dropping `dropped` at `index`, without
 * changing anything: the same rules as `moveSlot` (a move within the
 * container reorders, keeping the slot's meta) and `mirror`/`insertRef` (a new
 * slot carrying only `meta`). `index` counts slots before the drop, as the
 * ops do. Views lay out the projection to predict where the window lands.
 */
export function projectDrop(target: Container, dropped: Dropped, index: number, opts: { mirror?: boolean; meta?: SlotMeta } = {}): Projection {
  const slots = [...target.slots]
  const within = !opts.mirror && dropped.fromId === target.id
  const from = within ? slots.findIndex((s) => s.id === dropped.slotId) : -1
  if (from >= 0) {
    const [slot] = slots.splice(from, 1)
    const at = clamp(index > from ? index - 1 : index, slots.length)
    slots.splice(at, 0, opts.meta ? { ...slot, meta: { ...slot.meta, ...opts.meta } } : slot)
    return { slots, at }
  }
  const at = clamp(index, slots.length)
  slots.splice(at, 0, { id: PROJECTED_SLOT, nodeId: dropped.nodeId, meta: opts.meta ?? {} })
  return { slots, at }
}

const clamp = (i: number, n: number) => Math.max(0, Math.min(i, n))
