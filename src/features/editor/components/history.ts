import type { StorefrontTheme } from '@/db/schema/storefront'
import type { StorefrontBlock } from '@/features/storefront'

export const MAX_EDITOR_HISTORY_STEPS = 50

export interface EditorSnapshot {
  sections: StorefrontBlock[]
  theme: StorefrontTheme
}

export interface EditorHistoryState {
  future: EditorSnapshot[]
  past: EditorSnapshot[]
  present: EditorSnapshot
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date)
  )
}

function areArraysEqual(a: unknown[], b: unknown[]): boolean {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (!isDeepEqual(a[i], b[i])) return false
  }
  return true
}

function areObjectsEqual(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const keysA = Object.keys(a).filter(k => a[k] !== undefined)
  const keysB = Object.keys(b).filter(k => b[k] !== undefined)
  if (keysA.length !== keysB.length) return false
  return keysA.every(key => Object.hasOwn(b, key) && isDeepEqual(a[key], b[key]))
}

function isDeepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime()
  if (Array.isArray(a) && Array.isArray(b)) return areArraysEqual(a, b)
  if (isPlainObject(a) && isPlainObject(b)) return areObjectsEqual(a, b)
  return false
}

export function createHistory(initial: EditorSnapshot): EditorHistoryState {
  return {
    future: [],
    past: [],
    present: initial,
  }
}

export function pushHistory(state: EditorHistoryState, next: EditorSnapshot): EditorHistoryState {
  if (isDeepEqual(state.present, next)) {
    return state
  }

  const nextPast = [...state.past, state.present]
  const cappedPast =
    nextPast.length > MAX_EDITOR_HISTORY_STEPS
      ? nextPast.slice(nextPast.length - MAX_EDITOR_HISTORY_STEPS)
      : nextPast

  return {
    future: [],
    past: cappedPast,
    present: next,
  }
}

export function undoHistory(state: EditorHistoryState): EditorHistoryState {
  if (state.past.length === 0) {
    return state
  }

  const previous = state.past[state.past.length - 1]
  if (!previous) {
    return state
  }

  const nextFuture = [state.present, ...state.future]
  const cappedFuture =
    nextFuture.length > MAX_EDITOR_HISTORY_STEPS
      ? nextFuture.slice(0, MAX_EDITOR_HISTORY_STEPS)
      : nextFuture

  return {
    future: cappedFuture,
    past: state.past.slice(0, -1),
    present: previous,
  }
}

export function redoHistory(state: EditorHistoryState): EditorHistoryState {
  if (state.future.length === 0) {
    return state
  }

  const [next, ...restFuture] = state.future
  if (!next) {
    return state
  }

  const nextPast = [...state.past, state.present]
  const cappedPast =
    nextPast.length > MAX_EDITOR_HISTORY_STEPS
      ? nextPast.slice(nextPast.length - MAX_EDITOR_HISTORY_STEPS)
      : nextPast

  return {
    future: restFuture,
    past: cappedPast,
    present: next,
  }
}
