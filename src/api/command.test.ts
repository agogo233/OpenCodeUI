import { beforeEach, describe, expect, it, vi } from 'vitest'
import { executeCommand, getCommands } from './command'

const listMock = vi.fn()
const sessionCommandMock = vi.fn()
const switchAgentMock = vi.fn()
const switchModelMock = vi.fn()

vi.mock('./sdk', () => ({
  getSDKClient: () => ({
    command: {
      list: (...args: unknown[]) => listMock(...args),
    },
    session: {
      command: (...args: unknown[]) => sessionCommandMock(...args),
      switchAgent: (...args: unknown[]) => switchAgentMock(...args),
      switchModel: (...args: unknown[]) => switchModelMock(...args),
    },
  }),
  unwrap: (result: { data?: unknown }) => result.data,
}))

vi.mock('../store/serverStore', () => ({
  serverStore: {
    getActiveServerId: () => 'test-server',
  },
}))

describe('executeCommand', () => {
  beforeEach(() => {
    sessionCommandMock.mockReset()
    switchAgentMock.mockReset()
    switchModelMock.mockReset()
  })

  it('switches to the agent before running the command when agent is provided', async () => {
    sessionCommandMock.mockResolvedValue({ data: { ok: true } })
    switchAgentMock.mockResolvedValue({})

    await executeCommand('session-1', 'review', 'src/App.tsx', '/workspace/demo', 'srv-1', 'plan')

    expect(switchAgentMock).toHaveBeenCalledWith({ sessionID: 'session-1', agent: 'plan' })
    expect(sessionCommandMock).toHaveBeenCalledWith({
      sessionID: 'session-1',
      name: 'review',
      text: 'src/App.tsx',
    })
    const switchCall = switchAgentMock.mock.invocationCallOrder[0]
    const commandCall = sessionCommandMock.mock.invocationCallOrder[0]
    expect(switchCall).toBeLessThan(commandCall)
  })

  it('switches to the model before running the command when model is provided', async () => {
    sessionCommandMock.mockResolvedValue({ data: { ok: true } })
    switchModelMock.mockResolvedValue({})

    await executeCommand(
      'session-1',
      'review',
      'src/App.tsx',
      '/workspace/demo',
      'srv-1',
      'plan',
      { id: 'model-1', providerID: 'prov-1' },
    )

    expect(switchModelMock).toHaveBeenCalledWith({
      sessionID: 'session-1',
      model: { id: 'model-1', providerID: 'prov-1' },
    })
    const switchModelCall = switchModelMock.mock.invocationCallOrder[0]
    const commandCall = sessionCommandMock.mock.invocationCallOrder[0]
    expect(switchModelCall).toBeLessThan(commandCall)
  })

  it('omits model and agent switching when neither is provided', async () => {
    sessionCommandMock.mockResolvedValue({ data: { ok: true } })

    await executeCommand('session-1', 'review', 'src/App.tsx', '/workspace/demo', 'srv-1')

    expect(switchModelMock).not.toHaveBeenCalled()
    expect(switchAgentMock).not.toHaveBeenCalled()
    const params = sessionCommandMock.mock.calls[0][0] as Record<string, unknown>
    expect(params.name).toBe('review')
    expect(params.text).toBe('src/App.tsx')
    expect('agent' in params).toBe(false)
  })
})

describe('getCommands', () => {
  beforeEach(() => {
    listMock.mockReset()
  })

  it('marks frontend and api commands with stable sources', async () => {
    listMock.mockResolvedValue({ data: [{ name: 'review', description: 'Run project review' }] })

    const commands = await getCommands('/workspace/project')

    expect(commands).toEqual([
      { name: 'review', description: 'Run project review', source: 'api' },
      { name: 'new', description: 'Create a new chat session', source: 'frontend' },
      { name: 'compact', description: 'Compact session by summarizing conversation history', source: 'frontend' },
      { name: 'undo', description: 'Undo the last change (back to the previous user message)', source: 'frontend' },
      { name: 'redo', description: 'Redo the undone change', source: 'frontend' },
      { name: 'fork', description: 'Fork the current session into a new one', source: 'frontend' },
      { name: 'export', description: 'Export the session transcript as a JSON file', source: 'frontend' },
      { name: 'btw', description: 'Ask a one-off side question about this conversation (no tool calls)', source: 'frontend' },
    ])
  })

  it('keeps API commands as api commands even if names overlap frontend commands', async () => {
    listMock.mockResolvedValue({ data: [{ name: 'compact', description: 'Native compact command' }] })

    const commands = await getCommands('/workspace/project-overlap')

    expect(commands).toEqual([
      { name: 'compact', description: 'Native compact command', source: 'api' },
      { name: 'new', description: 'Create a new chat session', source: 'frontend' },
      { name: 'undo', description: 'Undo the last change (back to the previous user message)', source: 'frontend' },
      { name: 'redo', description: 'Redo the undone change', source: 'frontend' },
      { name: 'fork', description: 'Fork the current session into a new one', source: 'frontend' },
      { name: 'export', description: 'Export the session transcript as a JSON file', source: 'frontend' },
      { name: 'btw', description: 'Ask a one-off side question about this conversation (no tool calls)', source: 'frontend' },
    ])
  })
})
