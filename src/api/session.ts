// ============================================
// Session API Functions
// 基于 @opencode-ai/sdk: /session 相关接口
// ============================================

import { getSDKClient, unwrap } from './sdk'
import { resolveSessionTarget } from '../utils/sessionKey'
import { normalizeTodoItems } from './todo'
import { formatPathForApi } from '../utils/directoryUtils'
import { getSessionMessages } from './message'
import { normalizeFileDiffs } from '../types/api/file'
import { INITIAL_MESSAGE_LIMIT } from '../constants/pagination'
import { isReviewerPurgeCandidate } from '../utils/reviewerSession'
import type { ApiSession, SessionListParams, FileDiff, ApiMessageWithParts, ApiUserMessage } from './types'
import type { SessionStatusMap } from '../types/api/session'
import type { TodoItem } from '../types/api/event'

function normalizeSessionList(value: unknown): ApiSession[] {
  if (Array.isArray(value)) return value as ApiSession[]
  throw new Error('Invalid OpenCode session list response')
}

// ============================================
// Session Status & Diff
// ============================================

/**
 * 获取所有 session 的当前状态
 */
export async function getSessionStatus(directory?: string, serverId?: string): Promise<SessionStatusMap> {
  const sdk = getSDKClient(serverId)
  return unwrap(await sdk.session.status({ directory: formatPathForApi(directory, serverId) }))
}

/**
 * 获取 session 的 diff
 * 返回可在 UI 中渲染的 SnapshotFileDiff（过滤缺少 file 的异常项）
 */
export async function getSessionDiff(
  sessionId: string,
  directory?: string,
  messageId?: string,
  serverId?: string,
): Promise<FileDiff[]> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return normalizeFileDiffs(
    unwrap(
      await sdk.session.diff({
        sessionID: target.sessionId,
        directory: formatPathForApi(directory, target.serverId),
        messageID: messageId,
      }),
    ),
  )
}

function isUserMessage(message: ApiMessageWithParts): message is ApiMessageWithParts & { info: ApiUserMessage } {
  return message.info.role === 'user'
}

/**
 * 获取当前可见用户消息对应的本轮 diff
 *
 * 对齐 opencode 官方行为：官方 turn 模式的变更列表直接取最近一条 user 消息
 * 的 summary.diffs（见 packages/app/src/pages/session.tsx 的 turnDiffs），
 * 而不是全量拉取消息。这里只取最近一批消息（INITIAL_MESSAGE_LIMIT，分页语义），
 * 避免 limit=undefined 时的全量下载——带 directory 参数时，全量消息响应会包含
 * 整个工作区相关的文件 part，大项目里一次请求可能非常大（issue #157）。
 */
export async function getLastTurnDiff(sessionId: string, directory?: string, serverId?: string): Promise<FileDiff[]> {
  const [session, messages] = await Promise.all([
    getSession(sessionId, directory, serverId),
    getSessionMessages(sessionId, INITIAL_MESSAGE_LIMIT, directory, serverId),
  ])

  const userMessages = messages.filter(isUserMessage)
  const revertMessageId = session.revert?.messageID
  const visibleUserMessages = revertMessageId
    ? userMessages.filter(message => message.info.id < revertMessageId)
    : userMessages

  return normalizeFileDiffs(visibleUserMessages.at(-1)?.info.summary?.diffs)
}

// ============================================
// Session CRUD
// ============================================

/**
 * 获取 session 列表
 */
export async function getSessions(params: SessionListParams = {}, serverId?: string): Promise<ApiSession[]> {
  const sdk = getSDKClient(serverId)
  const { directory, roots, start, search, limit } = params
  return normalizeSessionList(
    unwrap(
      await sdk.session.list({
        directory: formatPathForApi(directory, serverId),
        roots,
        start,
        search,
        limit,
      }),
    ),
  )
}

/**
 * 清理 reviewer 自动审判会话（Auto Permissions review）残留孤儿。
 * 不传 directory = 全局枚举。
 *
 * 分页策略与 loadMore 一致：递增 limit 重新请求整表（服务端 start 是时间戳下界而非偏移量，
 * 不能用 start 做偏移分页），直到返回数 < limit 或触及安全上限；按 id 去重收集后批量删除，
 * 避免「删除导致列表偏移」造成的漏删。单个删除失败不影响整体（Promise.allSettled）。
 * 仅清理命中 reviewer 工作目录（opencode-auto-permissions/reviewer）的会话，不因 title 同名误删。
 *
 * @returns found 发现的 reviewer 会话数；deleted 成功删除数
 */
export async function purgeReviewerSessions(serverId?: string): Promise<{ found: number; deleted: number }> {
  const PAGE = 100
  const MAX_LIMIT = 1000

  const collected = new Map<string, ApiSession>()
  for (let limit = PAGE; ; limit += PAGE) {
    const data = await getSessions({ roots: false, limit }, serverId)
    for (const s of data) {
      if (isReviewerPurgeCandidate(s)) collected.set(s.id, s)
    }
    // 返回不足 limit = 已取完全量；或触及安全上限则停止
    if (data.length < limit || limit >= MAX_LIMIT) break
  }

  const results = await Promise.allSettled(
    [...collected.values()].map(s => deleteSession(s.id, s.directory, serverId)),
  )
  const deleted = results.filter(r => r.status === 'fulfilled').length

  return { found: collected.size, deleted }
}

/**
 * 获取单个 session
 */
export async function getSession(sessionId: string, directory?: string, serverId?: string): Promise<ApiSession> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return unwrap(await sdk.session.get({ sessionID: target.sessionId, directory: formatPathForApi(directory, target.serverId) }))
}

/**
 * 创建 session
 */
export async function createSession(
  params: {
    directory?: string
    title?: string
    parentID?: string
  } = {},
  serverId?: string,
): Promise<ApiSession> {
  const sdk = getSDKClient(serverId)
  const { directory, title, parentID } = params
  return unwrap(
    await sdk.session.create({
      directory: formatPathForApi(directory, serverId),
      title,
      parentID,
    }),
  )
}

/**
 * 更新 session
 */
export async function updateSession(
  sessionId: string,
  params: { title?: string; time?: { archived?: number } },
  directory?: string,
  serverId?: string,
): Promise<ApiSession> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return unwrap(
    await sdk.session.update({
      sessionID: target.sessionId,
      directory: formatPathForApi(directory, target.serverId),
      ...params,
    }),
  )
}

/**
 * 删除 session
 */
export async function deleteSession(sessionId: string, directory?: string, serverId?: string): Promise<boolean> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  unwrap(await sdk.session.delete({ sessionID: target.sessionId, directory: formatPathForApi(directory, target.serverId) }))
  return true
}

// ============================================
// Session Actions
// ============================================

/**
 * 中止 session
 */
export async function abortSession(sessionId: string, directory?: string, serverId?: string): Promise<boolean> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  unwrap(await sdk.session.abort({ sessionID: target.sessionId, directory: formatPathForApi(directory, target.serverId) }))
  return true
}

/**
 * 回退消息
 */
export async function revertMessage(
  sessionId: string,
  messageId: string,
  partId?: string,
  directory?: string,
  serverId?: string,
): Promise<ApiSession> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return unwrap(
    await sdk.session.revert({
      sessionID: target.sessionId,
      directory: formatPathForApi(directory, target.serverId),
      messageID: messageId,
      partID: partId,
    }),
  )
}

/**
 * 恢复已回退的消息
 */
export async function unrevertSession(sessionId: string, directory?: string, serverId?: string): Promise<ApiSession> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return unwrap(await sdk.session.unrevert({ sessionID: target.sessionId, directory: formatPathForApi(directory, target.serverId) }))
}

/**
 * 分享 session
 */
export async function shareSession(sessionId: string, directory?: string, serverId?: string): Promise<ApiSession> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return unwrap(await sdk.session.share({ sessionID: target.sessionId, directory: formatPathForApi(directory, target.serverId) }))
}

/**
 * 取消分享 session
 */
export async function unshareSession(sessionId: string, directory?: string, serverId?: string): Promise<ApiSession> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return unwrap(await sdk.session.unshare({ sessionID: target.sessionId, directory: formatPathForApi(directory, target.serverId) }))
}

/**
 * Fork session
 */
export async function forkSession(sessionId: string, messageId?: string, directory?: string, serverId?: string): Promise<ApiSession> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return unwrap(
    await sdk.session.fork({
      sessionID: target.sessionId,
      directory: formatPathForApi(directory, target.serverId),
      messageID: messageId,
    }),
  )
}

/**
 * 总结 session
 */
export async function summarizeSession(
  sessionId: string,
  params: { providerID: string; modelID: string; auto?: boolean },
  directory?: string,
  serverId?: string,
): Promise<boolean> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  unwrap(
    await sdk.session.summarize({
      sessionID: target.sessionId,
      directory: formatPathForApi(directory, target.serverId),
      ...params,
    }),
  )
  return true
}

/**
 * 获取子 session
 */
export async function getSessionChildren(sessionId: string, directory?: string, serverId?: string): Promise<ApiSession[]> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  return unwrap(await sdk.session.children({ sessionID: target.sessionId, directory: formatPathForApi(directory, target.serverId) }))
}

/**
 * Session Todo
 */
export type ApiTodo = TodoItem

/**
 * 获取 session 的 todo 列表
 * SDK 的 Todo 没有 id 字段，用 index+content+status 合成
 */
export async function getSessionTodos(sessionId: string, directory?: string, serverId?: string): Promise<ApiTodo[]> {
  const target = resolveSessionTarget(sessionId, serverId)
  const sdk = getSDKClient(target.serverId)
  const todos = unwrap(await sdk.session.todo({ sessionID: target.sessionId, directory: formatPathForApi(directory, target.serverId) }))
  return normalizeTodoItems(todos)
}
