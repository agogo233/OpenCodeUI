export const AI_REVIEW_MESSAGE_PREFIX = 'Auto Permissions is reviewing'

/** Whether a server-provided permission message is the plugin's background-review hint. */
export function isAiReviewMessage(message: string): boolean {
  return message.startsWith(AI_REVIEW_MESSAGE_PREFIX)
}
