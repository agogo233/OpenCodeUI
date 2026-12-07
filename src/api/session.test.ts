import { beforeEach, describe, expect, it, vi } from 'vitest'
import { purgeReviewerSessions } from './session'

// 通过 mock ./sdk 的 getSDKClient 注入 fake client，驱动 session.ts 内真实的
// getSessions / deleteSession 代码路径（分页 + 过滤 + Promise.allSettled）。
const { getSDKClientMock, listCalls, deleteCalls } = vi.hoisted(() => ({
  getSDKClientMock: vi.fn<() => unknown>(),
  listCalls: [] as Array<Record<string, unknown>>,
  deleteCalls: [] as Array<Record<string, unknown>>,
}))

vi.mock('./sdk', () => ({
  getSDKClient: getSDKClientMock,
  unwrap: (result: { data?: unknown; error?: unknown }) => {
    if (result.error != null) throw result.error instanceof Error ? result.error : new Error(String(result.error))
    return result.data
  },
}))

// deleteSession 经 resolveSessionTarget 解析复合 key；隔离 serverStore 依赖
vi.mock('../utils/sessionKey', () => ({
  resolveSessionTarget: (sessionId: string, serverId?: string) => ({ sessionId, serverId: serverId ?? 'local' }),
}))
vi.mock('../utils/directoryUtils', () => ({
  formatPathForApi: (dir?: string) => dir,
}))

function fakeSession(id: string, title?: string, directory?: string) {
  return { id, title, directory }
}

function installClient(sessions: Array<Record<string, unknown>>) {
  getSDKClientMock.mockReturnValue({
    session: {
      list: async (args: Record<string, unknown>) => {
        listCalls.push(args)
        // 无 start 偏移：返回全部；一页即结束（数量 < PAGE）
        return { data: sessions }
      },
      delete: async (args: Record<string, unknown>) => {
        deleteCalls.push(args)
        return { data: true }
      },
    },
  })
}

describe('purgeReviewerSessions', () => {
  beforeEach(() => {
    listCalls.length = 0
    deleteCalls.length = 0
  })

  it('删除匹配 title 或 reviewer 目录的会话，保留普通会话', async () => {
    const reviewerByTitle = fakeSession('s1', 'Auto Permissions review', '/tmp/opencode-auto-permissions/reviewer')
    const reviewerByDir = fakeSession('s2', '随便什么标题', '/tmp/opencode-auto-permissions/reviewer')
    const normal = fakeSession('s3', 'Fix login', '/home/git/working/OpenCodeUI')
    // title 同名但普通目录 → 不应被清理（purge 按目录判据）
    const lookalike = fakeSession('s4', 'Auto Permissions review', '/home/git/working/OpenCodeUI')
    installClient([reviewerByTitle, reviewerByDir, normal, lookalike])

    const result = await purgeReviewerSessions('local')

    expect(listCalls).toHaveLength(1) // 一页不足 PAGE，仅拉一次
    expect(result).toEqual({ found: 2, deleted: 2 })
    const deletedIds = deleteCalls.map(c => c.sessionID).sort()
    expect(deletedIds).toEqual(['s1', 's2'])
    // 删除时按会话自身目录定位
    const byDir = Object.fromEntries(deleteCalls.map(c => [c.sessionID, c.directory]))
    expect(byDir.s1).toBe('/tmp/opencode-auto-permissions/reviewer')
    expect(byDir.s2).toBe('/tmp/opencode-auto-permissions/reviewer')
  })

  it('无匹配时 found=0 且不调用删除', async () => {
    installClient([
      fakeSession('a', 'chat', '/home/x'),
      fakeSession('b', 'Auto Permissions review', '/home/git/working/OpenCodeUI'), // 仅 title 同名 → 不清理
    ])

    const result = await purgeReviewerSessions()

    expect(result).toEqual({ found: 0, deleted: 0 })
    expect(deleteCalls).toHaveLength(0)
  })

  it('部分删除失败时 deleted 只计成功数', async () => {
    // s1 成功、s2 抛错：覆写 client.delete 让 s2 失败
    getSDKClientMock.mockReturnValue({
      session: {
        list: async () => ({
          data: [
            fakeSession('s1', 'Auto Permissions review', '/tmp/opencode-auto-permissions/reviewer'),
            fakeSession('s2', 'Auto Permissions review', '/tmp/opencode-auto-permissions/reviewer'),
          ],
        }),
        delete: async (args: Record<string, unknown>) => {
          deleteCalls.push(args)
          if (args.sessionID === 's2') throw new Error('404 not found')
          return { data: true }
        },
      },
    })

    const result = await purgeReviewerSessions()

    expect(result).toEqual({ found: 2, deleted: 1 })
    expect(deleteCalls.map(c => c.sessionID).sort()).toEqual(['s1', 's2'])
  })
})
