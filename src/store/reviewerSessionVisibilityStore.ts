// ============================================
// Reviewer Session Visibility Store
// 「隐藏 auto-permissions 审查会话」全局开关（跨服务器共享）
// 开 = 各处隐藏审查会话（列表/搜索/通知）；关 = 显示
// 注意：只管显示，不清理——自动清扫与手动清理始终独立可用
// ============================================

import { useSyncExternalStore } from 'react'

const STORAGE_KEY = 'opencode:reviewer-session-hidden'

function loadHidden(): boolean {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    // 未设置过 → 默认隐藏（与开关上线前行为一致）
    return raw === null ? true : raw === 'true'
  } catch {
    return true
  }
}

class ReviewerSessionVisibilityStore {
  private state = loadHidden()
  private listeners = new Set<() => void>()

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): boolean => this.state

  /** 开关开（隐藏）时过滤；关则全部显示 */
  setHidden(value: boolean): void {
    if (this.state === value) return
    this.state = value
    try {
      localStorage.setItem(STORAGE_KEY, String(value))
    } catch {
      // ignore
    }
    this.listeners.forEach(listener => listener())
  }
}

export const reviewerSessionVisibilityStore = new ReviewerSessionVisibilityStore()

export function useReviewerSessionHidden(): boolean {
  return useSyncExternalStore(reviewerSessionVisibilityStore.subscribe, reviewerSessionVisibilityStore.getSnapshot)
}

export interface ReviewerVisibilityBackup {
  hidden: boolean
}

export function exportReviewerVisibilityBackup(): ReviewerVisibilityBackup {
  return { hidden: reviewerSessionVisibilityStore.getSnapshot() }
}

export function importReviewerVisibilityBackup(raw: unknown): void {
  // 仅当备份里带该模块且为布尔值时应用；旧备份无此模块 → 保留当前值
  if (raw && typeof raw === 'object' && typeof (raw as { hidden?: unknown }).hidden === 'boolean') {
    reviewerSessionVisibilityStore.setHidden((raw as { hidden: boolean }).hidden)
  }
}
