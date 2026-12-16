import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./sdk', () => ({ getSDKClient: vi.fn() }))

import { getSDKClient } from './sdk'
import { purgeReviewerSessions } from './session'
import type { Session } from './types'

const mockList = vi.fn()
const mockRemove = vi.fn()

function reviewerSession(id: string): Session {
  return {
    id,
    title: 'Auto Permissions review',
    location: { directory: '/tmp/opencode-auto-permissions/reviewer' },
  } as unknown as Session
}

function normalSession(id: string): Session {
  return {
    id,
    title: '普通会话',
    location: { directory: '/home/git/project' },
  } as unknown as Session
}

beforeEach(() => {
  mockList.mockReset()
  mockRemove.mockReset()
  vi.mocked(getSDKClient).mockReturnValue({
    session: { list: mockList, remove: mockRemove },
  } as never)
})

describe('purgeReviewerSessions', () => {
  it('翻页枚举命中会话并批量删除（单个失败不阻断）', async () => {
    // 第一页满页（100 条里 99 普通 + 1 reviewer），第二页 1 reviewer + 1 普通 + 结束
    const page1: Session[] = [reviewerSession('ses_r1'), ...Array.from({ length: 99 }, (_, i) => normalSession(`ses_a${i}`))]
    const page2: Session[] = [reviewerSession('ses_r2'), normalSession('ses_b0')]
    mockList
      .mockResolvedValueOnce({ data: page1, cursor: { next: 'c1' } })
      .mockResolvedValueOnce({ data: page2, cursor: null })
    mockRemove.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('server busy'))

    const result = await purgeReviewerSessions('local')

    expect(mockList).toHaveBeenCalledTimes(2)
    // 第二页必须带第一页的游标
    expect(mockList.mock.calls[1][0]).toMatchObject({ cursor: 'c1', limit: 100 })
    expect(mockRemove).toHaveBeenCalledTimes(2)
    expect(result).toEqual({ found: 2, deleted: 1 })
  })

  it('无命中时不删除任何会话', async () => {
    mockList.mockResolvedValueOnce({ data: [normalSession('ses_x')], cursor: null })

    const result = await purgeReviewerSessions()

    expect(mockRemove).not.toHaveBeenCalled()
    expect(result).toEqual({ found: 0, deleted: 0 })
  })

  it('同名普通会话（非 reviewer 工作目录）不被误删', async () => {
    const sameTitle: Session = {
      id: 'ses_user',
      title: 'Auto Permissions review',
      location: { directory: '/home/git/project' },
    } as unknown as Session
    mockList.mockResolvedValueOnce({ data: [sameTitle], cursor: null })

    const result = await purgeReviewerSessions()

    expect(mockRemove).not.toHaveBeenCalled()
    expect(result.found).toBe(0)
  })
})
