import { useCallback, useEffect, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import type { Agent, AgentTemplate } from '../../global/stores/useAgentsStore'
import { useAgentsStore } from '../../global/stores/useAgentsStore'
import type { OutputType } from '../../global/repositories/agents.repository'
import { DestinationPicker } from './DestinationPicker'
import { useModelKeysStore } from '../../global/stores/useModelKeysStore'
import { useToastStore } from '../../global/stores/useToastStore'
import { useIntegrationsStore } from '../../global/stores/useIntegrationsStore'
import { AGENT_COLORS, AGENT_ICONS, type AgentIconKey } from './AgentsPage'
import { ModelKeyModal } from './ModelKeyModal'
import { Modal } from '../../global/ui/Modal'
import { Button } from '../../global/ui/Button'
import { Field, Input } from '../../global/ui/Field'
import { MarkdownEditor } from '../../global/ui/MarkdownEditor'
import { AVAILABLE_TOOLS, getGmailButtonLabel, isGmailOAuthTool } from './available-tools'

type AgentEditorProps = {
  open: boolean
  initial: Agent | null
  template: AgentTemplate | null
  onClose: () => void
  onSave: () => void
}

const STYLE_TAG_SUGGESTIONS = ['Simple terms', 'To the point', 'Bullet points', 'Warm tone']

const MAX_STYLE_TAGS = 12
const MAX_STYLE_TAG_LENGTH = 60

const ROLES = ['Coach', 'Reminder', 'Tracker', 'Listener', 'Nagger', 'Summarizer', 'Curator', 'Planner']

const AVAILABLE_TOOL_IDS = new Set(AVAILABLE_TOOLS.map((tool) => tool.id))

/** Server template icons are display names; map them to the editor's keys. */
const TEMPLATE_ICON_KEYS: Record<string, AgentIconKey> = {
  mail: 'mail',
  briefcase: 'puzzle',
  newspaper: 'newspaper',
  sparkles: 'sparkles',
  bell: 'bell',
  search: 'search',
  calendar: 'clock',
}

function initialIconFor(initial: Agent | null, template: AgentTemplate | null): AgentIconKey {
  if (initial?.icon && initial.icon in AGENT_ICONS) return initial.icon as AgentIconKey
  if (template) return TEMPLATE_ICON_KEYS[template.icon.toLowerCase()] ?? 'brain'
  return 'brain'
}

export function AgentEditor({ open, initial, template, onClose, onSave }: AgentEditorProps) {
  const createAgent = useAgentsStore((state) => state.createAgent)
  const updateAgent = useAgentsStore((state) => state.updateAgent)
  const keys = useModelKeysStore((state) => state.keys)
  const pushToast = useToastStore((state) => state.push)

  const [name, setName] = useState(initial?.name ?? template?.name ?? '')
  const [role, setRole] = useState(initial?.role ?? template?.defaultRole ?? 'Coach')
  const [icon, setIcon] = useState<AgentIconKey>(() => initialIconFor(initial, template))
  const [color, setColor] = useState(initial?.color ?? AGENT_COLORS[0])
  const [description, setDescription] = useState(
    initial?.description ?? template?.defaultPrompt ?? template?.description ?? ''
  )
  const [styleTags, setStyleTags] = useState<string[]>(initial?.preferences ?? [])
  const [tagDraft, setTagDraft] = useState('')

  // Drop tool names that were removed from the registry; legacy AgentTool rows
  // would otherwise be sent back on save and rejected as unknown tools.
  const [enabledTools, setEnabledTools] = useState<string[]>(() =>
    (
      initial?.tools?.filter((tool) => tool.enabled).map((tool) => tool.toolName) ??
      template?.defaultTools ??
      []
    ).filter((toolId) => AVAILABLE_TOOL_IDS.has(toolId))
  )
  const [modelKeyId, setModelKeyId] = useState<string>(initial?.modelKeyId ?? '')
  const [maxTokens, setMaxTokens] = useState(initial?.maxTokens ?? 2000)
  const [draftOnly, setDraftOnly] = useState(initial?.draftOnly ?? true)
  const [output, setOutput] = useState<OutputType[]>(
    initial?.output ?? template?.defaultOutput ?? ['message']
  )

  const [showModelKeyModal, setShowModelKeyModal] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [instructionsOpen, setInstructionsOpen] = useState(true)

  const isGmailConnected = useIntegrationsStore((s) => s.isGmailConnected)
  const gmailEmail = useIntegrationsStore((s) => s.gmailEmail)
  const isGmailLoading = useIntegrationsStore((s) => s.isGmailLoading)
  const isGmailConnecting = useIntegrationsStore((s) => s.isGmailConnecting)
  const refreshGmail = useIntegrationsStore((s) => s.refreshGmail)
  const connectGmail = useIntegrationsStore((s) => s.connectGmail)
  const disconnectGmail = useIntegrationsStore((s) => s.disconnectGmail)

  useEffect(() => {
    if (open) void refreshGmail()
  }, [open, refreshGmail])

  const handleGmailCallbackResult = useCallback(async () => {
    // HashRouter: the callback redirects to `#/agents?gmail=...`, so the query
    // lives inside the hash, not in window.location.search.
    const hashQuery = window.location.hash.split('?')[1]
    if (!hashQuery) return
    const outcome = new URLSearchParams(hashQuery).get('gmail')
    if (!outcome) return
    // Drop the param before awaiting anything: this component is remounted every
    // time an agent is opened or saved, and a leftover ?gmail= would re-toast on
    // each remount and on every Inbox -> Agents navigation.
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${window.location.search}#${window.location.hash.split('?')[0]}`
    )
    await refreshGmail()
    const title =
      outcome === 'connected'
        ? 'Gmail connected'
        : outcome === 'denied'
          ? 'Gmail connection cancelled'
          : 'Gmail connection failed'
    useToastStore.getState().push({
      title,
      level: outcome === 'connected' ? 'info' : 'error',
    })
  }, [refreshGmail])

  useEffect(() => {
    void handleGmailCallbackResult()
  }, [handleGmailCallbackResult])

  const handleDisconnectGmail = async () => {
    await disconnectGmail()
    useToastStore.getState().push({ title: 'Gmail disconnected', level: 'info' })
  }

  const hasTag = (tag: string) => styleTags.some((value) => value.toLowerCase() === tag.toLowerCase())

  const toggleTag = (tag: string) => {
    setStyleTags((current) => {
      const exists = current.some((value) => value.toLowerCase() === tag.toLowerCase())
      if (exists) return current.filter((value) => value.toLowerCase() !== tag.toLowerCase())
      if (current.length >= MAX_STYLE_TAGS) return current
      return [...current, tag]
    })
  }

  const addTag = () => {
    const tag = tagDraft.trim().slice(0, MAX_STYLE_TAG_LENGTH)
    if (!tag || hasTag(tag) || styleTags.length >= MAX_STYLE_TAGS) return
    setStyleTags((current) => [...current, tag])
    setTagDraft('')
  }

  const removeTag = (tag: string) => {
    setStyleTags((current) => current.filter((value) => value !== tag))
  }

  const toggleTool = (toolId: string) => {
    setEnabledTools((current) =>
      current.includes(toolId) ? current.filter((t) => t !== toolId) : [...current, toolId]
    )
  }

  const handleSave = async () => {
    if (!name.trim()) return

    if (initial) {
      updateAgent(initial.id, {
        name: name.trim(),
        role,
        icon,
        color,
        description: description.trim(),
        preferences: styleTags,
        tools: enabledTools,
        modelKeyId: modelKeyId || null,
        maxTokens,
        draftOnly,
        output,
      })
      pushToast({ title: `${name.trim()} updated`, level: 'info' })
    } else {
      createAgent({
        name: name.trim(),
        role,
        icon,
        color,
        description: description.trim(),
        preferences: styleTags,
        sources: template?.defaultSources ?? [],
        output,
        draftOnly,
        modelKeyId: modelKeyId || undefined,
        maxTokens,
        templateId: template?.id,
        tools: enabledTools,
      })
      pushToast({ title: `${name.trim()} created`, level: 'info' })
    }
    onSave()
  }

  const selectedKey = keys.find((k) => k.id === modelKeyId)
  const PreviewIcon = AGENT_ICONS[icon]

  return (
    <Modal open={open} onClose={onClose} title={initial ? `Edit ${initial.name}` : 'New agent'} width="max-w-2xl">
      <div className="flex flex-col gap-5">
        <div className="rounded-2xl border border-(--border) bg-(--surface-2)/40 p-4">
          <div className="flex items-start gap-3">
            <span
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl"
              style={{
                backgroundColor: `color-mix(in srgb, ${color} 18%, transparent)`,
                color,
              }}
              aria-hidden="true"
            >
              <PreviewIcon size={22} />
            </span>
            <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
              <Field label="Name">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Focus Coach"
                  autoFocus
                />
              </Field>
              <Field label="Role">
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5 text-sm outline-none transition focus:border-(--accent)"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </Field>
            </div>
          </div>

          <div className="mt-3 flex flex-col gap-2 border-t border-(--border) pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-(--text-muted)">Icon</span>
              {(Object.keys(AGENT_ICONS) as AgentIconKey[]).map((key) => {
                const OptionIcon = AGENT_ICONS[key]
                const selected = icon === key
                return (
                  <button
                    key={key}
                    type="button"
                    aria-label={`Use ${key} icon`}
                    aria-pressed={selected}
                    onClick={() => setIcon(key)}
                    className={`grid h-8 w-8 place-items-center rounded-lg border transition ${
                      selected
                        ? 'border-(--accent) bg-(--accent-soft) text-(--accent)'
                        : 'border-(--border) text-(--text-muted) hover:bg-(--surface)'
                    }`}
                  >
                    <OptionIcon size={15} />
                  </button>
                )
              })}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-[11px] font-medium text-(--text-muted)">Color</span>
              {AGENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Use ${c} color`}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                  className={`grid h-6 w-6 place-items-center rounded-full transition ${
                    color === c ? 'ring-2 ring-(--accent) ring-offset-2 ring-offset-(--surface)' : ''
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {color === c ? <Check size={12} className="text-white" /> : null}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-xs font-medium text-(--text-muted)">Response tags</span>
          <div className="flex flex-wrap gap-1.5">
            {STYLE_TAG_SUGGESTIONS.map((tag) => {
              const active = hasTag(tag)
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleTag(tag)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'bg-(--accent) text-(--on-accent)'
                      : 'bg-(--surface-2) text-(--text-muted) hover:bg-(--border)'
                  }`}
                >
                  {tag}
                </button>
              )
            })}
            {styleTags
              .filter((tag) => !STYLE_TAG_SUGGESTIONS.some((preset) => preset.toLowerCase() === tag.toLowerCase()))
              .map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => removeTag(tag)}
                  title={`Remove ${tag}`}
                  className="inline-flex items-center gap-1 rounded-full bg-(--accent) px-3 py-1 text-xs font-medium text-(--on-accent)"
                >
                  {tag}
                  <X size={11} />
                </button>
              ))}
          </div>
          <div className="mt-2 flex gap-2">
            <Input
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addTag()
                }
              }}
              maxLength={MAX_STYLE_TAG_LENGTH}
              placeholder="Add your own (e.g. no emojis)"
            />
            <Button type="button" variant="soft" size="sm" onClick={addTag} disabled={!tagDraft.trim()}>
              Add
            </Button>
          </div>
          <span className="mt-1 block text-xs text-(--text-muted)">
            Optional. Added to the agent&apos;s instructions.
          </span>
        </div>

        <div className="rounded-xl border border-(--border) bg-(--surface-2)/40">
          <button
            type="button"
            onClick={() => setInstructionsOpen((open) => !open)}
            className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left"
          >
            <span>
              <span className="block text-sm font-medium">Instructions</span>
              <span className="block text-[11px] text-(--text-muted)">
                The agent&apos;s written playbook. Sent with every run.
              </span>
            </span>
            <ChevronDown
              size={16}
              className={`shrink-0 transition-transform ${instructionsOpen ? 'rotate-180' : ''}`}
            />
          </button>
          {instructionsOpen ? (
            <div className="border-t border-(--border) p-3">
              <MarkdownEditor
                value={description}
                onChange={setDescription}
                placeholder={'Keeps sessions short, celebrates every finished block.\n\n## Rules\n- Always summarize with bullets\n- Cheer at the end of every block\n\n## Tone\nEncouraging but direct.'}
              />
            </div>
          ) : null}
        </div>

        <div className="border-t border-(--border) pt-4">
          <h3 className="mb-3 text-sm font-semibold">What can they access?</h3>
          <div className="grid gap-2 sm:grid-cols-2">
            {AVAILABLE_TOOLS.map((tool) => {
              const enabled = enabledTools.includes(tool.id)
              return (
                <div
                  key={tool.id}
                  className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                    enabled
                      ? 'border-(--accent) bg-(--accent-soft)/50'
                      : 'border-(--border) bg-(--surface)'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{tool.name}</p>
                    <p className="text-[11px] text-(--text-muted)">{tool.description}</p>
                  </div>
                  {tool.requiresOAuth ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isGmailLoading || isGmailConnecting || !isGmailOAuthTool(tool)}
                      onClick={() => {
                        if (!isGmailOAuthTool(tool)) return
                        if (isGmailConnected) {
                          if (enabled) toggleTool(tool.id)
                          void handleDisconnectGmail()
                        } else {
                          if (!enabled) toggleTool(tool.id)
                          void connectGmail()
                        }
                      }}
                    >
                      {getGmailButtonLabel(tool, isGmailConnected, gmailEmail, isGmailConnecting)}
                    </Button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleTool(tool.id)}
                      aria-pressed={enabled}
                      aria-label={`${enabled ? 'Disable' : 'Enable'} ${tool.name}`}
                      className={`relative h-5 w-9 shrink-0 rounded-full transition ${
                        enabled ? 'bg-(--success)' : 'bg-(--border-strong)'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                          enabled ? 'left-[18px]' : 'left-0.5'
                        }`}
                      />
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        <div className="border-t border-(--border) pt-4">
          <h3 className="mb-3 text-sm font-semibold">Model & output</h3>
          <div className="flex flex-col gap-3">
            <Field label="Model key">
              <div className="flex gap-2">
                <select
                  value={modelKeyId}
                  onChange={(e) => setModelKeyId(e.target.value)}
                  className="flex-1 rounded-xl border border-(--border) bg-(--surface) px-3 py-2.5 text-sm outline-none transition focus:border-(--accent)"
                >
                  <option value="">No key selected</option>
                  {keys.map((k) => (
                    <option key={k.id} value={k.id}>{k.label} ({k.provider})</option>
                  ))}
                </select>
                <Button variant="soft" size="sm" onClick={() => setShowModelKeyModal(true)}>
                  Add key
                </Button>
              </div>
              {selectedKey ? (
                <p className="mt-1 text-xs text-(--text-muted)">
                  {selectedKey.provider} &middot; {selectedKey.defaultModel}
                </p>
              ) : (
                <p className="mt-1 text-xs text-(--text-muted)">
                  No key yet — the chat can still run on the default model.
                </p>
              )}
            </Field>

            <DestinationPicker selected={output} onChange={setOutput} />
          </div>
        </div>

        <div className="border-t border-(--border) pt-4">
          <button
            onClick={() => setAdvancedOpen(!advancedOpen)}
            className="flex w-full items-center justify-between text-sm font-semibold"
          >
            <span>Advanced</span>
            <ChevronDown size={16} className={`transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
          </button>
          {advancedOpen ? (
            <div className="mt-3 flex flex-col gap-3">
              <label className="flex items-center justify-between rounded-xl bg-(--surface-2) px-3 py-2.5">
                <div>
                  <p className="text-sm font-medium">Draft mode only</p>
                  <p className="text-[11px] text-(--text-muted)">
                    Writes only to the Inbox. Notes, tasks, and calendar events wait for your approval.
                  </p>
                </div>
                <button
                  onClick={() => setDraftOnly(!draftOnly)}
                  className={`relative h-5 w-9 shrink-0 rounded-full transition ${
                    draftOnly ? 'bg-(--success)' : 'bg-(--border-strong)'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                      draftOnly ? 'left-[18px]' : 'left-0.5'
                    }`}
                  />
                </button>
              </label>

              <Field label={`Max tokens: ${maxTokens.toLocaleString()}`}>
                <input
                  type="range"
                  min={500}
                  max={8000}
                  step={100}
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(Number(e.target.value))}
                  className="w-full accent-(--accent)"
                />
                <div className="mt-1 flex justify-between text-[11px] text-(--text-muted)">
                  <span>500</span>
                  <span>8,000</span>
                </div>
              </Field>

              <p className="rounded-xl bg-(--surface-2) px-3 py-2 text-xs text-(--text-muted)">
                Runs use the selected model key. Your provider bills those tokens directly —
                OnTrack does not resell tokens or apply its own overage.
              </p>
            </div>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 border-t border-(--border) pt-4">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={!name.trim()} onClick={handleSave}>
            {initial ? 'Save changes' : 'Create agent'}
          </Button>
        </div>
      </div>

      <ModelKeyModal open={showModelKeyModal} onClose={() => setShowModelKeyModal(false)} />
    </Modal>
  )
}
