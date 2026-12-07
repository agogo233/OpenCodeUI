import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { autoApproveStore } from '../../../store'
import type { AlwaysAllowMode } from '../../../store/autoApproveStore'
import { themeStore, type ToolCardStyle } from '../../../store/themeStore'
import { serverStore } from '../../../store/serverStore'
import { multiServerStore } from '../../../store/multiServerStore'
import { reviewerSessionVisibilityStore, useReviewerSessionHidden } from '../../../store/reviewerSessionVisibilityStore'
import { purgeReviewerSessions } from '../../../api'
import { Toggle, SegmentedControl, SettingRow, SettingField, SettingsSection } from './SettingsUI'

export function AgentSettings() {
  const { t } = useTranslation(['settings'])
  const [alwaysAllowMode, setAlwaysAllowMode] = useState<AlwaysAllowMode>(autoApproveStore.alwaysAllowMode)
  const [approvePendingOnFullAuto, setApprovePendingOnFullAuto] = useState(autoApproveStore.approvePendingOnFullAuto)
  const [queueFollowupMessages, setQueueFollowupMessages] = useState(themeStore.queueFollowupMessages)
  const [descriptiveToolSteps, setDescriptiveToolSteps] = useState(themeStore.descriptiveToolSteps)
  const [inlineToolRequests, setInlineToolRequests] = useState(themeStore.inlineToolRequests)
  const [toolCardStyle, setToolCardStyle] = useState(themeStore.toolCardStyle)
  const [immersiveMode, setImmersiveMode] = useState(themeStore.immersiveMode)
  const [compactInlinePermission, setCompactInlinePermission] = useState(themeStore.compactInlinePermission)
  const [processCollapseEnabled, setProcessCollapseEnabled] = useState(themeStore.processCollapseEnabled)
  // 清理审批会话：running 防重入；result 展示最近一次结果（deleted 为跨服务器汇总，failedServers 为失败的服务器数）
  const [purgeRunning, setPurgeRunning] = useState(false)
  const [purgeResult, setPurgeResult] = useState<{ deleted: number; failedServers: number } | null>(null)

  // 隐藏审查会话开关（只管显示；清理功能独立，始终可用）
  const hideReviewerSessions = useReviewerSessionHidden()
  const toggleHideReviewerSessions = () => {
    reviewerSessionVisibilityStore.setHidden(!hideReviewerSessions)
  }

  const handlePurgeReviewerSessions = async () => {
    if (purgeRunning) return
    setPurgeRunning(true)
    setPurgeResult(null)
    try {
      // 多服务器模式清理各订阅服务器；单服务器只清活动服务器
      const serverIds = multiServerStore.isEnabled()
        ? multiServerStore.getSubscribedServerIds()
        : [serverStore.getActiveServerId()]
      let deleted = 0
      let failedServers = 0
      for (const serverId of serverIds) {
        try {
          const { deleted: n } = await purgeReviewerSessions(serverId)
          deleted += n
        } catch {
          // 单个服务器不可达/失败：记录后继续清理其余服务器
          failedServers += 1
        }
      }
      setPurgeResult({ deleted, failedServers })
    } finally {
      setPurgeRunning(false)
    }
  }

  const handleAlwaysAllowModeChange = (mode: AlwaysAllowMode) => {
    const hasFrontendRules = autoApproveStore.getDebugInfo().sessions.some(session => session.rules.length > 0)
    if (mode === 'backend' && hasFrontendRules && !window.confirm(t('agent.clearFrontendRulesConfirm'))) return false
    setAlwaysAllowMode(mode)
    autoApproveStore.setAlwaysAllowMode(mode)
    if (mode === 'backend') autoApproveStore.clearAllRules()
    return true
  }

  const handleImmersiveModeToggle = () => {
    const next = !immersiveMode
    setImmersiveMode(next)
    themeStore.setImmersiveMode(next)
    setInlineToolRequests(next)
    setDescriptiveToolSteps(next)
    setToolCardStyle(next ? 'compact' : 'classic')
    setCompactInlinePermission(next)
  }

  const toggleApprovePending = () => {
    const next = !approvePendingOnFullAuto
    setApprovePendingOnFullAuto(next)
    autoApproveStore.setApprovePendingOnFullAuto(next)
  }

  const toggleQueueFollowup = () => {
    const next = !queueFollowupMessages
    setQueueFollowupMessages(next)
    themeStore.setQueueFollowupMessages(next)
  }

  const toggleInlineToolRequests = () => {
    const next = !inlineToolRequests
    setInlineToolRequests(next)
    themeStore.setInlineToolRequests(next)
  }

  const toggleDescriptiveToolSteps = () => {
    const next = !descriptiveToolSteps
    setDescriptiveToolSteps(next)
    themeStore.setDescriptiveToolSteps(next)
  }

  const toggleProcessCollapse = () => {
    const next = !processCollapseEnabled
    setProcessCollapseEnabled(next)
    themeStore.setProcessCollapseEnabled(next)
  }

  const toggleCompactInlinePermission = () => {
    const next = !compactInlinePermission
    setCompactInlinePermission(next)
    themeStore.setCompactInlinePermission(next)
  }

  return (
    <div>
      <SettingsSection title={t('agent.behavior')} description={t('agent.behaviorDesc')}>
        <SettingField label={t('chat.alwaysAllowMode')} description={t('chat.alwaysAllowModeDesc')}>
          <div className="w-full max-w-[280px]">
            <SegmentedControl
              value={alwaysAllowMode}
              options={[
                { value: 'backend', label: t('chat.alwaysAllowBackend') },
                { value: 'frontend', label: t('chat.alwaysAllowFrontend') },
              ]}
              onChange={v => handleAlwaysAllowModeChange(v as AlwaysAllowMode)}
            />
          </div>
        </SettingField>

        <SettingRow
          label={t('chat.approvePendingOnFullAuto')}
          description={t('chat.approvePendingOnFullAutoDesc')}
          onClick={toggleApprovePending}
        >
          <Toggle enabled={approvePendingOnFullAuto} onChange={toggleApprovePending} />
        </SettingRow>

        <SettingRow
          label={t('chat.queueFollowupMessages')}
          description={t('chat.queueFollowupMessagesDesc')}
          onClick={toggleQueueFollowup}
        >
          <Toggle enabled={queueFollowupMessages} onChange={toggleQueueFollowup} />
        </SettingRow>

        <SettingRow
          label={t('agent.hideReviewerSessions')}
          description={t('agent.hideReviewerSessionsDesc')}
          onClick={toggleHideReviewerSessions}
        >
          <Toggle enabled={hideReviewerSessions} onChange={toggleHideReviewerSessions} />
        </SettingRow>

        <SettingRow label={t('agent.purgeReviewerSessions')} description={t('agent.purgeReviewerSessionsDesc')}>
          <div className="flex items-center gap-2">
            {purgeResult !== null && (
              <span className="text-[length:var(--fs-xs)] text-text-400">
                {purgeResult.failedServers > 0
                  ? t('agent.purgeReviewerSessionsPartial', {
                      deleted: purgeResult.deleted,
                      failed: purgeResult.failedServers,
                    })
                  : t('agent.purgeReviewerSessionsResult', { count: purgeResult.deleted })}
              </span>
            )}
            <button
              type="button"
              onClick={handlePurgeReviewerSessions}
              disabled={purgeRunning}
              className="h-7 px-2 rounded-md text-[length:var(--fs-xs)] font-medium text-accent-main-100 hover:bg-accent-main-100/10 transition-colors disabled:opacity-50"
            >
              {purgeRunning ? t('agent.purgeReviewerSessionsRunning') : t('agent.purgeReviewerSessionsButton')}
            </button>
          </div>
        </SettingRow>
      </SettingsSection>

      <SettingsSection title={t('agent.toolInteraction')} description={t('agent.toolInteractionDesc')}>
        <SettingRow
          label={t('chat.immersiveMode')}
          description={t('chat.immersiveModeDesc')}
          onClick={handleImmersiveModeToggle}
        >
          <Toggle enabled={immersiveMode} onChange={handleImmersiveModeToggle} />
        </SettingRow>

        <SettingRow
          label={t('chat.inlineToolRequests')}
          description={t('chat.inlineToolRequestsDesc')}
          onClick={toggleInlineToolRequests}
        >
          <Toggle enabled={inlineToolRequests} onChange={toggleInlineToolRequests} />
        </SettingRow>

        <SettingRow
          label={t('chat.descriptiveToolSteps')}
          description={t('chat.descriptiveToolStepsDesc')}
          onClick={toggleDescriptiveToolSteps}
        >
          <Toggle enabled={descriptiveToolSteps} onChange={toggleDescriptiveToolSteps} />
        </SettingRow>

        <SettingRow
          label={t('chat.processCollapse')}
          description={t('chat.processCollapseDesc')}
          onClick={toggleProcessCollapse}
        >
          <Toggle enabled={processCollapseEnabled} onChange={toggleProcessCollapse} />
        </SettingRow>

        <SettingRow
          label={t('chat.compactInlinePermission')}
          description={t('chat.compactInlinePermissionDesc')}
          onClick={toggleCompactInlinePermission}
        >
          <Toggle enabled={compactInlinePermission} onChange={toggleCompactInlinePermission} />
        </SettingRow>

        <SettingField label={t('chat.toolCardStyle')} description={t('chat.toolCardStyleDesc')}>
          <div className="w-full max-w-[280px]">
            <SegmentedControl
              value={toolCardStyle}
              options={[
                { value: 'classic', label: t('chat.toolCardClassic') },
                { value: 'compact', label: t('chat.toolCardCompact') },
              ]}
              onChange={v => {
                setToolCardStyle(v as ToolCardStyle)
                themeStore.setToolCardStyle(v as ToolCardStyle)
              }}
            />
          </div>
        </SettingField>
      </SettingsSection>
    </div>
  )
}
