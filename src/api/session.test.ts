import { beforeEach, describe, expect, it, vi } from 'vitest'
import { summarizeSession } from './session'

const switchModelMock = vi.fn()
const compactMock = vi.fn()

vi.mock('./sdk', () => ({
  getSDKClient: () => ({
    session: {
      switchModel: (...args: unknown[]) => switchModelMock(...args),
      compact: (...args: unknown[]) => compactMock(...args),
    },
  }),
}))

vi.mock('../store/serverStore', () => ({
  serverStore: {
    getActiveServerId: () => 'test-server',
  },
}))

describe('summarizeSession', () => {
  beforeEach(() => {
    switchModelMock.mockReset()
    compactMock.mockReset()
  })

  it('switches to the model before compacting when model params are provided', async () => {
    switchModelMock.mockResolvedValue({})
    compactMock.mockResolvedValue({})

    await summarizeSession('session-1', { providerID: 'prov-1', modelID: 'model-1' }, '/workspace', 'srv-1')

    expect(switchModelMock).toHaveBeenCalledWith({
      sessionID: 'session-1',
      model: { id: 'model-1', providerID: 'prov-1' },
    })
    expect(compactMock).toHaveBeenCalledWith({ sessionID: 'session-1' })
    const switchCall = switchModelMock.mock.invocationCallOrder[0]
    const compactCall = compactMock.mock.invocationCallOrder[0]
    expect(switchCall).toBeLessThan(compactCall)
  })

  it('omits model switching when model params are not provided', async () => {
    compactMock.mockResolvedValue({})

    await summarizeSession('session-1', undefined, '/workspace', 'srv-1')

    expect(switchModelMock).not.toHaveBeenCalled()
    expect(compactMock).toHaveBeenCalledWith({ sessionID: 'session-1' })
  })
})
