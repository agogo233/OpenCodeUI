import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('settingsBackup', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    vi.resetModules()
  })

  it('exports settings as module snapshots', async () => {
    localStorage.setItem('theme-preset', 'claude')
    localStorage.setItem('theme-mode', 'dark')
    localStorage.setItem('opencode-sidebar-expanded', 'false')
    localStorage.setItem('opencode-sidebar-keep-global-on-open', 'true')
    localStorage.setItem('opencode-right-panel-width', '512')
    localStorage.setItem('notifications-enabled', 'true')
    localStorage.setItem('opencode:toast-enabled', 'false')
    localStorage.setItem('srv:local:last-directory', '/workspace/project')
    localStorage.setItem('srv:local:opencode-auto-approve-enabled', 'true')

    const { exportSettingsBackup } = await import('./settingsBackup')
    const { data } = await exportSettingsBackup()
    const backup = JSON.parse(new TextDecoder().decode(data)) as {
      schemaVersion: number
      modules: Record<string, unknown>
    }

    expect(backup.schemaVersion).toBe(2)
    expect((backup.modules.theme as { presetId: string }).presetId).toBe('claude')
    expect((backup.modules.layout as { rightPanelWidth: number }).rightPanelWidth).toBe(512)
    expect((backup.modules.layout as { sidebarKeepGlobalOnOpen: boolean }).sidebarKeepGlobalOnOpen).toBe(true)
    expect((backup.modules.notifications as { browserNotificationsEnabled: boolean }).browserNotificationsEnabled).toBe(
      true,
    )
    expect(
      (backup.modules.perServerStorage as { entries: Record<string, string> }).entries['srv:local:last-directory'],
    ).toBe('/workspace/project')
  })

  it('restores settings from module snapshots', async () => {
    localStorage.setItem('theme-preset', 'claude')
    localStorage.setItem('theme-mode', 'dark')
    localStorage.setItem('opencode-sidebar-expanded', 'false')
    localStorage.setItem('opencode-sidebar-keep-global-on-open', 'true')
    localStorage.setItem('opencode-right-panel-width', '512')
    localStorage.setItem('notifications-enabled', 'true')
    localStorage.setItem('opencode:toast-enabled', 'false')
    localStorage.setItem('srv:local:last-directory', '/workspace/project')
    localStorage.setItem('srv:local:opencode-auto-approve-enabled', 'true')

    const { exportSettingsBackup, importSettingsBackup } = await import('./settingsBackup')
    const { data, fileName } = await exportSettingsBackup()
    const file = new File([new TextDecoder().decode(data)], fileName, { type: 'application/json' })

    localStorage.clear()
    sessionStorage.clear()

    await importSettingsBackup(file)

    expect(localStorage.getItem('theme-preset')).toBe('claude')
    expect(localStorage.getItem('theme-mode')).toBe('dark')
    expect(localStorage.getItem('opencode-sidebar-expanded')).toBe('false')
    expect(localStorage.getItem('opencode-sidebar-keep-global-on-open')).toBe('true')
    expect(localStorage.getItem('opencode-right-panel-width')).toBe('512')
    expect(localStorage.getItem('notifications-enabled')).toBe('true')
    expect(localStorage.getItem('srv:local:last-directory')).toBe('/workspace/project')
    expect(localStorage.getItem('srv:local:opencode-auto-approve-enabled')).toBe('true')
    expect(localStorage.getItem('opencode:toast-enabled')).toBe('false')
    expect(sessionStorage.getItem('opencode-active-server')).toBe('local')
  })

  it('exports the reviewer visibility default when never set', async () => {
    const { exportSettingsBackup } = await import('./settingsBackup')
    const { data } = await exportSettingsBackup()
    const backup = JSON.parse(new TextDecoder().decode(data)) as { modules: Record<string, unknown> }
    // 可选模块：未设置过 → 默认隐藏
    expect((backup.modules.reviewerVisibility as { hidden: boolean }).hidden).toBe(true)
  })

  it('round-trips the reviewer visibility setting', async () => {
    localStorage.setItem('opencode:reviewer-session-hidden', 'false')

    const { exportSettingsBackup, importSettingsBackup } = await import('./settingsBackup')
    const { reviewerSessionVisibilityStore } = await import('../store/reviewerSessionVisibilityStore')
    const { data, fileName } = await exportSettingsBackup()
    const file = new File([new TextDecoder().decode(data)], fileName, { type: 'application/json' })

    // 经 store 切到隐藏开启（内存与 localStorage 同步为 true）
    reviewerSessionVisibilityStore.setHidden(true)
    expect(localStorage.getItem('opencode:reviewer-session-hidden')).toBe('true')

    await importSettingsBackup(file)

    expect(localStorage.getItem('opencode:reviewer-session-hidden')).toBe('false')
    expect(reviewerSessionVisibilityStore.getSnapshot()).toBe(false)
  })

  it('tolerates old backups without the optional reviewerVisibility module', async () => {
    const { exportSettingsBackup, importSettingsBackup } = await import('./settingsBackup')
    const { reviewerSessionVisibilityStore } = await import('../store/reviewerSessionVisibilityStore')
    const { data, fileName } = await exportSettingsBackup()

    // 模拟旧备份：删掉可选模块
    const oldBackup = JSON.parse(new TextDecoder().decode(data)) as { modules: Record<string, unknown> }
    delete oldBackup.modules.reviewerVisibility

    reviewerSessionVisibilityStore.setHidden(false)
    expect(localStorage.getItem('opencode:reviewer-session-hidden')).toBe('false')

    const file = new File([JSON.stringify(oldBackup)], fileName, { type: 'application/json' })
    await importSettingsBackup(file)

    // 缺模块时保留当前值
    expect(localStorage.getItem('opencode:reviewer-session-hidden')).toBe('false')
    expect(reviewerSessionVisibilityStore.getSnapshot()).toBe(false)
  })
})
