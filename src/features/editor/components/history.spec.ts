import type { EditorSnapshot } from './history'
import type { StorefrontBlock } from '@/features/storefront'

import { describe, expect, it } from 'vitest'

import {
  createHistory,
  MAX_EDITOR_HISTORY_STEPS,
  pushHistory,
  redoHistory,
  undoHistory,
} from './history'

function makeSnapshot(title: string, themeColor = '#C6936B'): EditorSnapshot {
  const heroBlock: StorefrontBlock = {
    id: 'blk-hero-1',
    type: 'hero',
    content: { title },
    isVisible: true,
    region: 'sections',
    sortOrder: 1,
  }
  return {
    sections: [heroBlock],
    theme: {
      fontFamily: 'font-sans',
      layoutId: 'roast-craft',
      themeColor,
    },
  }
}

describe('editor history (50-step Undo/Redo)', () => {
  it('initializes with empty past and future stacks and MAX_EDITOR_HISTORY_STEPS = 50', () => {
    expect(MAX_EDITOR_HISTORY_STEPS).toBe(50)

    const initial = makeSnapshot('Initial Hero')
    const state = createHistory(initial)

    expect(state.present).toEqual(initial)
    expect(state.past).toEqual([])
    expect(state.future).toEqual([])
  })

  it('pushes distinct snapshots, clears future, and drops duplicate snapshots', () => {
    const s0 = makeSnapshot('Step 0')
    const s1 = makeSnapshot('Step 1')
    const s1Duplicate = makeSnapshot('Step 1')
    const s2 = makeSnapshot('Step 2')

    let state = createHistory(s0)
    state = pushHistory(state, s1)
    expect(state.past).toEqual([s0])
    expect(state.present).toEqual(s1)
    expect(state.future).toEqual([])

    // Duplicate snapshot should be a no-op returning the same state reference
    const afterDuplicate = pushHistory(state, s1Duplicate)
    expect(afterDuplicate).toBe(state)

    // Undo then push a new snapshot must clear future
    state = undoHistory(state)
    expect(state.present).toEqual(s0)
    expect(state.future).toEqual([s1])

    state = pushHistory(state, s2)
    expect(state.past).toEqual([s0])
    expect(state.present).toEqual(s2)
    expect(state.future).toEqual([])
  })

  it('drops duplicate snapshots even when object property keys are in different order', () => {
    const base = makeSnapshot('Same')
    const reorderedTheme = Object.fromEntries([
      ['themeColor', '#C6936B'],
      ['layoutId', 'roast-craft'],
      ['fontFamily', 'font-sans'],
    ]) as EditorSnapshot['theme']
    const reorderedBlock = Object.fromEntries([
      ['sortOrder', 1],
      ['region', 'sections'],
      ['isVisible', true],
      ['content', { title: 'Same' }],
      ['type', 'hero'],
      ['id', 'blk-hero-1'],
    ]) as unknown as StorefrontBlock
    const reorderedKeys = Object.fromEntries([
      ['theme', reorderedTheme],
      ['sections', [reorderedBlock]],
    ]) as unknown as EditorSnapshot

    const state = createHistory(base)
    expect(pushHistory(state, reorderedKeys)).toBe(state)
  })

  it('caps past stack at 50 entries and drops the oldest snapshot when pushing step 51', () => {
    let state = createHistory(makeSnapshot('Step 0'))

    for (let i = 1; i <= 55; i += 1) {
      state = pushHistory(state, makeSnapshot(`Step ${i}`))
    }

    expect(state.past).toHaveLength(50)
    expect(state.present.sections[0]?.content.title).toBe('Step 55')
    // Oldest retained past entry should be Step 5 (Steps 0..4 evicted)
    expect(state.past[0]?.sections[0]?.content.title).toBe('Step 5')
    expect(state.past[49]?.sections[0]?.content.title).toBe('Step 54')
  })

  it('supports undoHistory and redoHistory across multiple steps and returns unchanged state at bounds', () => {
    const s0 = makeSnapshot('Zero')
    const s1 = makeSnapshot('One')
    const s2 = makeSnapshot('Two', '#A7744E')

    let state = createHistory(s0)
    // Undo at empty past is a no-op
    expect(undoHistory(state)).toBe(state)
    // Redo at empty future is a no-op
    expect(redoHistory(state)).toBe(state)

    state = pushHistory(state, s1)
    state = pushHistory(state, s2)

    state = undoHistory(state)
    expect(state.present).toEqual(s1)
    expect(state.past).toEqual([s0])
    expect(state.future).toEqual([s2])

    state = undoHistory(state)
    expect(state.present).toEqual(s0)
    expect(state.past).toEqual([])
    expect(state.future).toEqual([s1, s2])
    expect(undoHistory(state)).toBe(state)

    state = redoHistory(state)
    expect(state.present).toEqual(s1)
    expect(state.past).toEqual([s0])
    expect(state.future).toEqual([s2])

    state = redoHistory(state)
    expect(state.present).toEqual(s2)
    expect(state.past).toEqual([s0, s1])
    expect(state.future).toEqual([])
    expect(redoHistory(state)).toBe(state)
  })
})
