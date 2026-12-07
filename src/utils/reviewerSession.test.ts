import { describe, expect, it } from 'vitest'
import { isReviewerPurgeCandidate, isReviewerSession, REVIEWER_SESSION_TITLE } from './reviewerSession'

describe('isReviewerSession', () => {
  it('matches exact reviewer title', () => {
    expect(isReviewerSession({ title: REVIEWER_SESSION_TITLE })).toBe(true)
  })

  it('does not match similar but different titles', () => {
    expect(isReviewerSession({ title: `${REVIEWER_SESSION_TITLE} (old)` })).toBe(false)
    expect(isReviewerSession({ title: 'auto permissions review' })).toBe(false)
  })

  it('matches the reviewer working directory segment (incl. /reviewer) on any platform', () => {
    expect(isReviewerSession({ directory: '/tmp/opencode-auto-permissions/reviewer' })).toBe(true)
    expect(
      isReviewerSession({ directory: 'C:\\Users\\x\\AppData\\Local\\Temp\\opencode-auto-permissions\\reviewer' }),
    ).toBe(true)
  })

  it('does NOT match a project path that merely contains opencode-auto-permissions (no /reviewer)', () => {
    // 例如插件源码仓库本身的工作目录，不能被误隐藏
    expect(isReviewerSession({ directory: '/home/git/working/opencode-plugins/opencode-auto-permissions' })).toBe(false)
  })

  it('does not match ordinary sessions', () => {
    expect(isReviewerSession({ title: 'Fix login bug', directory: '/home/git/working/OpenCodeUI' })).toBe(false)
  })

  it('returns false for empty input', () => {
    expect(isReviewerSession({})).toBe(false)
    expect(isReviewerSession({ title: undefined, directory: undefined })).toBe(false)
  })
})

describe('isReviewerPurgeCandidate', () => {
  it('only matches the reviewer working directory, never by title alone', () => {
    // title 同名但目录是普通项目目录 → 不允许删除
    expect(isReviewerPurgeCandidate({ title: REVIEWER_SESSION_TITLE, directory: '/home/git/working/OpenCodeUI' })).toBe(
      false,
    )
    // 真实 reviewer 目录（tmp，含 /reviewer）→ 允许删除
    expect(isReviewerPurgeCandidate({ directory: '/tmp/opencode-auto-permissions/reviewer' })).toBe(true)
    // 反斜杠归一化
    expect(
      isReviewerPurgeCandidate({
        directory: 'C:\\Users\\x\\AppData\\Local\\Temp\\opencode-auto-permissions\\reviewer',
      }),
    ).toBe(true)
    // 缺 directory → 不允许删除
    expect(isReviewerPurgeCandidate({ title: REVIEWER_SESSION_TITLE })).toBe(false)
    expect(isReviewerPurgeCandidate({})).toBe(false)
  })
})
