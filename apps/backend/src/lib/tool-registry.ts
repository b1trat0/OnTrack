/**
 * The tool catalogue is dependency-free on purpose: it is imported by the
 * registry test under Node's type-stripping loader, where extensionless runtime
 * imports cannot resolve. Keep it free of service/http imports.
 */

export type ToolDefinition = {
  name: string
  label: string
  description: string
  category: string
  icon: string
  requiresOAuth: string | null
}

/**
 * Tools the runner can actually execute.
 *
 * `agent.runner.gatherContext` only reads Gmail and news. Anything else would be
 * a stored permission with no effect, so it is not offered.
 */
export const TOOL_REGISTRY: ToolDefinition[] = [
  { name: 'email_read', label: 'Read Emails', description: 'Read emails from your inbox', category: 'data', icon: 'Mail', requiresOAuth: 'gmail' },
  { name: 'news_read', label: 'Read News', description: 'Read latest news articles', category: 'data', icon: 'Newspaper', requiresOAuth: null },
]

export function listAvailableTools(): ToolDefinition[] {
  return TOOL_REGISTRY
}
