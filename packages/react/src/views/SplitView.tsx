import { Fragment, useRef } from 'react'
import { contentBox, indexFromPoint } from '../dnd/dropAdapters'
import type { Rect } from '../dnd/resolveDrop'
import { getContainer, projectDrop, setViewState } from '@cwm/core'
import { pathKey } from '@cwm/core'
import { isDerived, splitSizes } from '@cwm/core'
import type { Container } from '@cwm/core'
import { Child, startPointerDrag, useDropAdapter, useDropCandidates, type ViewProps } from './NodeView'
import { useWs } from '../workspace'

export function SplitView({ container, path, depth }: ViewProps) {
  const ws = useWs()
  const ref = useRef<HTMLDivElement>(null)
  const key = pathKey(path)
  const dir = container.viewState.split?.direction ?? 'row'
  const sizes = splitSizes(container)

  useDropAdapter(path, (x, y) => ({
    index: indexFromPoint(ref.current, `:scope > [data-slot-in="${key}"]`, x, y, dir === 'row' ? 'x' : 'y'),
  }))
  // Each index, laid out: the cells resize around the new one, so the
  // window lands where the pointer is (and the preview is the real cell).
  useDropCandidates(path, (dropped, { mirror }) => {
    const el = ref.current
    if (!el) return []
    const box = contentBox(el)
    const gap = el.querySelector<HTMLElement>(':scope > .divider')?.[dir === 'row' ? 'offsetWidth' : 'offsetHeight'] ?? DIVIDER_PX
    return Array.from({ length: container.slots.length + 1 }, (_, index) => {
      const { slots, at } = projectDrop(container, dropped, index, { mirror })
      return { placement: { index }, rect: splitCells(splitSizes({ ...container, slots }), box, dir, gap)[at] }
    })
  })

  const onDivider = (i: number) => (e: React.PointerEvent) => {
    const el = ref.current
    if (!el) return
    const total = dir === 'row' ? el.clientWidth : el.clientHeight
    const start = splitSizes(container)
    startPointerDrag(e, (dx, dy) => {
      const deltaPct = ((dir === 'row' ? dx : dy) / total) * 100
      const pair = start[i] + start[i + 1]
      const a = Math.max(5, Math.min(pair - 5, start[i] + deltaPct))
      const next = [...start]
      next[i] = a
      next[i + 1] = pair - a
      // Interacting materializes sizes for every child (they become stored).
      ws.act(
        (d) => {
          getContainer(d, container.id).slots.forEach((s, j) => (s.meta.split = { size: next[j] }))
        },
        { key: 'split:' + container.id },
      )
    })
  }

  if (!container.slots.length) return <div className="empty">Empty split. ⌘K › Add.</div>

  return (
    <div className={`split-view ${dir}`} ref={ref}>
      {container.slots.map((s, i) => (
        <Fragment key={s.id}>
          {i > 0 && <div className={`divider ${dir}`} onPointerDown={onDivider(i - 1)} />}
          <div className="split-cell" data-slot-in={key} style={{ flexGrow: sizes[i], flexBasis: 0 }}>
            <Child container={container} slot={s} path={path} depth={depth} derived={isDerived(s, 'split') && container.slots.some((x) => !isDerived(x, 'split'))} />
          </div>
        </Fragment>
      ))}
    </div>
  )
}

const DIVIDER_PX = 6

/** The cells of a split with these sizes (percentages), as flex lays them out. */
function splitCells(sizes: number[], box: Rect, dir: 'row' | 'column', gap: number): Rect[] {
  const row = dir === 'row'
  const free = (row ? box.width : box.height) - gap * Math.max(0, sizes.length - 1)
  let pos = row ? box.left : box.top
  return sizes.map((s) => {
    const len = (free * s) / 100
    const r = row ? { left: pos, top: box.top, width: len, height: box.height } : { left: box.left, top: pos, width: box.width, height: len }
    pos += len + gap
    return r
  })
}

/** Header toggle: side by side ↔ stacked. */
export function SplitControls({ container }: { container: Container }) {
  const ws = useWs()
  const dir = container.viewState.split?.direction ?? 'row'
  return (
    <button
      className="ghost small"
      title={dir === 'row' ? 'Side by side (click to stack)' : 'Stacked (click to put side by side)'}
      onClick={() => ws.act((d) => setViewState(d, container.id, 'split', { direction: dir === 'row' ? 'column' : 'row' }))}
    >
      {dir === 'row' ? '⇆' : '⇅'}
    </button>
  )
}
