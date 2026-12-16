import { beforeEach, describe, expect, it, vi } from 'vitest'

const STORAGE_KEY = 'opencode:reviewer-session-hidden'

describe('reviewerSessionVisibilityStore', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.resetModules()
  })

  it('defaults to hidden when nothing is persisted', async () => {
    const { reviewerSessionVisibilityStore } = await import('./reviewerSessionVisibilityStore')
    expect(reviewerSessionVisibilityStore.getSnapshot()).toBe(true)
  })

  it('respects a persisted value and survives a store reload', async () => {
    localStorage.setItem(STORAGE_KEY, 'false')
    let store = (await import('./reviewerSessionVisibilityStore')).reviewerSessionVisibilityStore
    expect(store.getSnapshot()).toBe(false)

    vi.resetModules()
    store = (await import('./reviewerSessionVisibilityStore')).reviewerSessionVisibilityStore
    expect(store.getSnapshot()).toBe(false)
  })

  it('setHidden persists and notifies subscribers once', async () => {
    const { reviewerSessionVisibilityStore } = await import('./reviewerSessionVisibilityStore')
    let calls = 0
    const unsubscribe = reviewerSessionVisibilityStore.subscribe(() => calls++)

    reviewerSessionVisibilityStore.setHidden(false)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('false')
    expect(reviewerSessionVisibilityStore.getSnapshot()).toBe(false)
    expect(calls).toBe(1)

    // 同值再写不触发
    reviewerSessionVisibilityStore.setHidden(false)
    expect(calls).toBe(1)

    unsubscribe()
    reviewerSessionVisibilityStore.setHidden(true)
    expect(calls).toBe(1)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('true')
  })

  it('backup export/import round-trips, and import ignores missing/invalid payloads', async () => {
    const { reviewerSessionVisibilityStore, exportReviewerVisibilityBackup, importReviewerVisibilityBackup } =
      await import('./reviewerSessionVisibilityStore')

    reviewerSessionVisibilityStore.setHidden(false)
    expect(exportReviewerVisibilityBackup()).toEqual({ hidden: false })

    // 旧备份无此模块 / 非法值 → 保留当前值
    importReviewerVisibilityBackup(undefined)
    importReviewerVisibilityBackup({ hidden: 'yes' })
    importReviewerVisibilityBackup('junk')
    expect(reviewerSessionVisibilityStore.getSnapshot()).toBe(false)

    importReviewerVisibilityBackup({ hidden: true })
    expect(reviewerSessionVisibilityStore.getSnapshot()).toBe(true)
    expect(localStorage.getItem(STORAGE_KEY)).toBe('true')
  })
})
