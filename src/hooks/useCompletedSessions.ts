// ============================================
// useCompletedSessions — 活跃 tab「全部历史」视图的数据源
//
// 从 sessionIndexStore 取「活跃服务器全部目录」的根会话索引，
// 剔除 activeSessionStore 中正在运行的同服务器会话，
// 得到「已完成」历史列表（索引本身已按 time.updated 倒序）。
//
// 与 useSessions 的差异：
//   - 不做目录过滤（跨全部文件夹）
//   - 不隐藏 reviewer 会话（与 flat Recents 的 useSessionContext 口径一致）
//   - 不做本地切片，全量交给 SessionList 自行分组/滚动
// ============================================

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { serverStore } from '../store/serverStore'
import { sessionIndexStore } from '../store/sessionIndexStore'
import { activeSessionStore } from '../store/activeSessionStore'
import { splitSessionKey } from '../utils/sessionKey'
import type { Session } from '../types/api/session'

/** 稳定引用：useSyncExternalStore 每次渲染拿到同一个 subscribe，避免反复解绑 */
const subscribeServerStore = serverStore.subscribe.bind(serverStore)
const getActiveServerId = () => serverStore.getActiveServerId()

export interface CompletedSessionsResult {
  /** 作用域服务器（活跃服务器） */
  serverId: string
  /** 已完成会话（索引 − 运行中），按 time.updated 倒序 */
  sessions: Session[]
  /** 服务端还有下一页没拉 */
  hasMore: boolean
  /** 首页未就绪且无错误（首屏加载中） */
  isLoading: boolean
  /** 翻页中 */
  isLoadingMore: boolean
  /** 至少成功拉过一页（区分加载中与空态） */
  ready: boolean
  /** 翻下一页（滚动到底时调用） */
  loadMore: () => void
}

export function useCompletedSessions(): CompletedSessionsResult {
  const serverId = useSyncExternalStore(subscribeServerStore, getActiveServerId, getActiveServerId)

  const snapshot = useSyncExternalStore(
    sessionIndexStore.subscribe,
    () => sessionIndexStore.getSnapshot(serverId),
    () => sessionIndexStore.getSnapshot(serverId),
  )

  const busyEntries = useSyncExternalStore(
    activeSessionStore.subscribe,
    activeSessionStore.getBusySessionsSnapshot,
    activeSessionStore.getBusySessionsSnapshot,
  )

  const [isLoadingMore, setIsLoadingMore] = useState(false)
  // 记录发起翻页时的服务器：跨服务器切走后，旧服务器的 promise 落地时
  // 不得误清新服务器在飞的翻页标记（低危竞态，避免 spinner 闪烁）
  const loadMoreServerIdRef = useRef(serverId)

  // 挂载 / 切服务器：确保索引可用（30s 内命中则不请求）
  useEffect(() => {
    void sessionIndexStore.ensure(serverId)
  }, [serverId])

  // 切服务器时清掉在飞翻页标记，避免旧服务器的 promise 落地后残留 spinner
  useEffect(() => {
    loadMoreServerIdRef.current = serverId
    setIsLoadingMore(false)
  }, [serverId])

  // 仅属于当前作用域服务器的运行中会话 rawId 集合
  const busyRawIds = useMemo(() => {
    const set = new Set<string>()
    for (const entry of busyEntries) {
      const { serverId: sid, sessionId } = splitSessionKey(entry.sessionId)
      if (sid === serverId) set.add(sessionId)
    }
    return set
  }, [busyEntries, serverId])

  const sessions = useMemo(
    () => snapshot.sessions.filter(session => !busyRawIds.has(session.id)),
    [snapshot.sessions, busyRawIds],
  )

  const loadMore = useCallback(() => {
    if (isLoadingMore || !snapshot.hasMore) return
    const calledOnServer = serverId
    setIsLoadingMore(true)
    void sessionIndexStore.loadMore(serverId).finally(() => {
      // 仅当仍停留在发起时所在服务器才清标记（切走后由上面 effect 已清）
      if (loadMoreServerIdRef.current === calledOnServer) {
        setIsLoadingMore(false)
      }
    })
  }, [isLoadingMore, snapshot.hasMore, serverId])

  return {
    serverId,
    sessions,
    hasMore: snapshot.hasMore,
    isLoading: !snapshot.ready && !snapshot.error,
    isLoadingMore,
    ready: snapshot.ready,
    loadMore,
  }
}
