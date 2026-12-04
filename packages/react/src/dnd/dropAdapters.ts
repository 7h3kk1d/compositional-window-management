import type { Dropped, SlotMeta } from '@cwm/core'
import type { Rect } from './resolveDrop'

/**
 * Each rendered container registers how a drop at a screen point maps into
 * *its own* semantics: canvas → x/y, tabs/split/grid → index, dock → side.
 */
export type DropPlacement = { index?: number; meta?: SlotMeta }
export type DropAdapter = (clientX: number, clientY: number) => DropPlacement

/**
 * Model-driven drops (after Declarative Dragging, Horowitz, Blinn & Heer):
 * instead of mapping the pointer to a placement, a view lists every placement
 * it offers the dragged window, each with where the window would be in the
 * layout that placement produces. The drop snaps to the candidate nearest the
 * pointer, and the preview shows exactly where the window will land.
 */
export interface DropCandidate {
  placement: DropPlacement
  /** Where the dropped window would be afterwards, in client coordinates. */
  rect: Rect
}
export type DropCandidates = (dropped: Dropped, opts: { mirror: boolean }) => DropCandidate[]

/** The candidate whose predicted position is nearest the pointer. */
export function closestCandidate(cands: DropCandidate[], x: number, y: number): DropCandidate | undefined {
  let best: DropCandidate | undefined
  let bestD = Infinity
  for (const c of cands) {
    const d = Math.hypot(x - (c.rect.left + c.rect.width / 2), y - (c.rect.top + c.rect.height / 2))
    if (d < bestD) {
      bestD = d
      best = c
    }
  }
  return best
}

/** An element's content box (inside its padding), in client coordinates. */
export function contentBox(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect()
  const cs = getComputedStyle(el)
  const px = (v: string) => parseFloat(v) || 0
  const left = r.left + px(cs.paddingLeft) + px(cs.borderLeftWidth)
  const top = r.top + px(cs.paddingTop) + px(cs.borderTopWidth)
  return {
    left,
    top,
    width: r.right - px(cs.paddingRight) - px(cs.borderRightWidth) - left,
    height: r.bottom - px(cs.paddingBottom) - px(cs.borderBottomWidth) - top,
  }
}


/** Index for linear layouts: compare the pointer to child midpoints. */
export function indexFromPoint(
  body: HTMLElement | null,
  selector: string,
  x: number,
  y: number,
  axis: 'x' | 'y' | 'xy',
): number | undefined {
  if (!body) return undefined
  const items = Array.from(body.querySelectorAll<HTMLElement>(selector))
  if (!items.length) return 0
  if (axis === 'xy') {
    let best = items.length
    let bestD = Infinity
    items.forEach((el, i) => {
      const r = el.getBoundingClientRect()
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      const d = Math.hypot(x - cx, y - cy)
      if (d < bestD) {
        bestD = d
        best = x < cx ? i : i + 1
      }
    })
    return best
  }
  for (let i = 0; i < items.length; i++) {
    const r = items[i].getBoundingClientRect()
    const mid = axis === 'x' ? r.left + r.width / 2 : r.top + r.height / 2
    if ((axis === 'x' ? x : y) < mid) return i
  }
  return items.length
}
