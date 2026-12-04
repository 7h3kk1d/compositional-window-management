import { describe, expect, it } from 'vitest'
import { addChild, getContainer, makeContainer, makeLeaf, mirror, moveSlot } from './ops'
import { PROJECTED_SLOT, projectDrop } from './project'
import type { Doc } from './types'

function setup() {
  const a = makeContainer('a', 'split')
  const b = makeContainer('b', 'split')
  const d: Doc = { root: a.id, nodes: { [a.id]: a, [b.id]: b } }
  const as = ['a0', 'a1', 'a2'].map((t) => addChild(d, a.id, makeLeaf(t, 'note', { text: '' })))
  addChild(d, b.id, makeLeaf('b0', 'note', { text: '' }))
  const titles = (slots: { nodeId: string }[]) => slots.map((s) => d.nodes[s.nodeId].title)
  return { d, a: getContainer(d, a.id), b: getContainer(d, b.id), as, titles }
}

describe('projectDrop agrees with the ops it predicts', () => {
  it('within a container: same order as moveSlot, for every index', () => {
    for (let index = 0; index <= 3; index++) {
      const { d, a, as, titles } = setup()
      const dropped = { fromId: a.id, slotId: as[0], nodeId: a.slots[0].nodeId }
      const p = projectDrop(a, dropped, index)
      moveSlot(d, a.id, as[0], a.id, { index })
      expect(titles(p.slots)).toEqual(titles(getContainer(d, a.id).slots))
      expect(p.slots[p.at].id).toBe(as[0])
    }
  })

  it('from elsewhere: a new slot at the index, as moveSlot inserts it', () => {
    for (let index = 0; index <= 3; index++) {
      const { d, a, b, titles } = setup()
      const dropped = { fromId: b.id, slotId: b.slots[0].id, nodeId: b.slots[0].nodeId }
      const p = projectDrop(a, dropped, index, { meta: { split: { size: 10 } } })
      moveSlot(d, b.id, b.slots[0].id, a.id, { index, meta: { split: { size: 10 } } })
      expect(titles(p.slots)).toEqual(titles(getContainer(d, a.id).slots))
      expect(p.slots[p.at]).toMatchObject({ id: PROJECTED_SLOT, meta: { split: { size: 10 } } })
    }
  })

  it('a mirror within the same container adds a slot instead of moving', () => {
    const { d, a, as, titles } = setup()
    const nodeId = a.slots[0].nodeId
    const p = projectDrop(a, { fromId: a.id, slotId: as[0], nodeId }, 2, { mirror: true })
    mirror(d, nodeId, a.id, { index: 2 })
    expect(titles(p.slots)).toEqual(titles(getContainer(d, a.id).slots))
    expect(p.at).toBe(2)
  })

  it('does not change the container', () => {
    const { a, as, titles } = setup()
    const before = titles(a.slots)
    projectDrop(a, { fromId: a.id, slotId: as[0], nodeId: a.slots[0].nodeId }, 3)
    expect(titles(a.slots)).toEqual(before)
  })
})
