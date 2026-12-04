import { useDraggable, useDroppable } from '@dnd-kit/core'
import { useCallback, useEffect, useRef } from 'react'
import { indexFromPoint } from '../dnd/dropAdapters'
import type { DropData } from '../dnd/resolveDrop'
import { projectDrop, refCounts, removeSlot, setViewState, slotView } from '@cwm/core'
import { pathKey } from '@cwm/core'
import type { Container, Path, Slot } from '@cwm/core'
import { Child, FrameControls, MirrorBadge, Title, useDropAdapter, useDropCandidates, type ViewProps } from './NodeView'
import { displayTitle } from '@cwm/core'
import { useWsStore, useWs, viewInfo } from '../workspace'

/**
 * Tabs: the tab *is* the child's header (title, grip, mirror badge), so the
 * active child renders without its own title bar; its controls (view
 * switcher, +, ⋯) sit at the right end of the strip.
 */
export function TabsView({ container, path, depth }: ViewProps) {
  const ws = useWs()
  const stripRef = useRef<HTMLDivElement>(null)
  const key = pathKey(path)
  const activeId = container.viewState.tabs?.active
  const active = container.slots.find((s) => s.id === activeId) ?? container.slots[0]
  const activeNode = useWsStore((s) => (active ? s.doc.nodes[active.nodeId] : undefined))

  useDropAdapter(path, (x, y) => ({ index: indexFromPoint(stripRef.current, `[data-slot-in="${key}"]`, x, y, 'x') }))
  // Each index, laid out: the tabs as they'd be after the drop, at today's
  // widths (the dragged tab keeps its own; one from elsewhere gets the average).
  useDropCandidates(path, (dropped, { mirror }) => {
    const strip = stripRef.current
    if (!strip) return []
    const widths = new Map<string, number>()
    strip.querySelectorAll<HTMLElement>(`[data-slot-in="${key}"]`).forEach((t) => widths.set(t.dataset.slot ?? '', t.offsetWidth))
    const avg = widths.size ? [...widths.values()].reduce((a, b) => a + b, 0) / widths.size : NEW_TAB_PX
    const newW = widths.get(dropped.slotId) ?? avg
    const r = strip.getBoundingClientRect()
    return Array.from({ length: container.slots.length + 1 }, (_, index) => {
      const { slots, at } = projectDrop(container, dropped, index, { mirror })
      const w = (i: number) => (i === at ? newW : (widths.get(slots[i].id) ?? avg))
      let left = r.left - strip.scrollLeft
      for (let i = 0; i < at; i++) left += w(i)
      return { placement: { index }, rect: { left, top: r.top, width: w(at), height: r.height } }
    })
  })

  return (
    <div className="tabs-view">
      <div className="tab-bar">
        <div className="tab-strip" ref={stripRef} role="tablist">
          {container.slots.map((s) => (
            <Tab key={s.id} container={container} slot={s} path={path} active={s === active} />
          ))}
          <button
            className="ghost tab-add"
            title="New tab"
            onClick={() => {
              ws.get().setFocus(path)
              ws.get().openPalette('add')
            }}
          >
            +
          </button>
        </div>
        {active && activeNode && (
          <div className="tab-controls">
            <FrameControls node={activeNode} path={[...path, active.id]} view={active.view} />
          </div>
        )}
      </div>
      <div className="tab-panel">
        {/* Inactive tabs stay mounted (hidden): iframes keep their state, and a
            window being dragged out of a tab survives switching tabs mid-drag. */}
        {container.slots.map((s) => (
          <div key={s.id} className="tab-page" hidden={s !== active}>
            <Child container={container} slot={s} path={path} depth={depth} bare />
          </div>
        ))}
        {!active && <div className="empty">No tabs. Press + or ⌘K › Add.</div>}
      </div>
    </div>
  )
}

const NEW_TAB_PX = 120

function Tab({ container, slot, path, active }: { container: Container; slot: Slot; path: Path; active: boolean }) {
  const ws = useWs()
  const node = useWsStore((s) => s.doc.nodes[slot.nodeId])
  const shown = useWsStore((s) => displayTitle(s.doc, slot.nodeId, { view: slot.view }))
  const refs = useWsStore((s) => refCounts(s.doc).get(slot.nodeId) ?? 0)
  const childPath = [...path, slot.id]
  const focused = useWsStore((s) => pathKey(s.focus) === pathKey(childPath))
  const drag = useDraggable({
    id: 'drag:' + pathKey(childPath),
    data: { fromId: container.id, slotId: slot.id, nodeId: slot.nodeId, path: childPath, title: shown },
  })
  // Tabs are drop targets too: the middle of a container tab drops *into*
  // it, the sides reorder. Hovering a tab mid-drag switches to it.
  const drop = useDroppable({
    id: 'droptab:' + pathKey(childPath),
    data: {
      kind: 'tab',
      parentId: container.id,
      parentPath: path,
      nodeId: slot.nodeId,
      childPath,
      isContainer: node?.type === 'container',
      title: shown,
    } satisfies DropData,
  })
  // must be stable: a fresh callback each render would detach/reattach the
  // node and make dnd-kit lose the active element's rect mid-drag
  const { setNodeRef: setDragRef } = drag
  const { setNodeRef: setDropRef } = drop
  const setRefs = useCallback(
    (el: HTMLElement | null) => {
      setDragRef(el)
      setDropRef(el)
    },
    [setDragRef, setDropRef],
  )
  useEffect(() => {
    if (!drop.isOver || active || drag.isDragging) return
    const t = setTimeout(() => ws.act((d) => setViewState(d, container.id, 'tabs', { active: slot.id })), 550)
    return () => clearTimeout(t)
  }, [drop.isOver, active, drag.isDragging, container.id, slot.id])
  if (!node) return null
  return (
    <div
      ref={setRefs}
      {...drag.listeners}
      {...drag.attributes}
      role="tab"
      aria-selected={active}
      data-slot-in={pathKey(path)}
      data-slot={slot.id}
      className={`tab ${active ? 'active' : ''} ${focused ? 'focused' : ''} ${drag.isDragging ? 'dragging' : ''} ${
        drop.isOver && !drag.isDragging ? 'drop-hover' : ''
      }`}
      title="Click to show · double-click title to rename · drag to move (⌥ to mirror)"
      onClick={() => {
        ws.act((d) => setViewState(d, container.id, 'tabs', { active: slot.id }))
        ws.get().setFocus(childPath)
      }}
    >
      <span className="kind-icon">
        {node.type === 'container' ? viewInfo(ws, slotView(ws.get().doc, slot)).icon : ws.kinds.get(node.content.kind)?.icon}
      </span>
      <Title id={node.id} view={slot.view} />
      <MirrorBadge nodeId={node.id} refs={refs} />
      <button
        className="ghost tab-close"
        title="Close tab"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          ws.act((d) => removeSlot(d, container.id, slot.id))
        }}
      >
        ×
      </button>
    </div>
  )
}
