// reviewer 自动审判会话（auto-permissions 插件）的识别。
// 该会话由插件在 os.tmpdir()/opencode-auto-permissions/reviewer 下临时创建，
// 判完即删；孤儿仅出现在「审判中途服务器重启」。

export const REVIEWER_SESSION_TITLE = 'Auto Permissions review'

// 工作目录路径段（含 /reviewer 后缀）。按「路径段」而非裸子串匹配，
// 避免误伤路径里恰好含 opencode-auto-permissions 的真实项目（如插件源码仓库本身）。
export const REVIEWER_DIR_SEGMENT = 'opencode-auto-permissions/reviewer'

function normalizeDir(dir: string): string {
  return dir.replace(/\\/g, '/')
}

/** 是否 reviewer 审判会话：title 精确相等，或 directory 命中 reviewer 工作目录段。 */
export function isReviewerSession(session: { title?: string; directory?: string }): boolean {
  if (session.title === REVIEWER_SESSION_TITLE) return true
  if (session.directory && normalizeDir(session.directory).includes(REVIEWER_DIR_SEGMENT)) return true
  return false
}

/**
 * 破坏性清理（purge）的严格判据：只认 reviewer 工作目录，不因 title 同名而删除。
 * 插件创建的 reviewer 会话 directory 恒为该 tmp 目录，故可可靠命中；
 * 而用户手动起名为 'Auto Permissions review' 的普通会话 directory 是项目路径，不会被误删。
 */
export function isReviewerPurgeCandidate(session: { title?: string; directory?: string }): boolean {
  const dir = session.directory
  return dir !== undefined && normalizeDir(dir).includes(REVIEWER_DIR_SEGMENT)
}
