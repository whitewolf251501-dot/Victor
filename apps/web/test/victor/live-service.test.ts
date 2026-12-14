import test from 'node:test'
import assert from 'node:assert/strict'
import { liveAuth, liveData } from '../../src/lib/victor/services/live-service'
import { ALL_MODULES, COMMAND_MODULES, STUDIO_MODULES } from '../../src/lib/victor/modules'

test('Workspace module registry contains all 20 modules (9 Command + 11 Studio)', () => {
  assert.equal(COMMAND_MODULES.length, 9)
  assert.equal(STUDIO_MODULES.length, 11)
  assert.equal(ALL_MODULES.length, 20)
})

test('liveAuth delegates to server /api/auth/owner/* endpoints without localStorage secrets', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url === '/api/auth/owner/status') {
      return new Response(
        JSON.stringify({ configured: true, authenticated: true, trustedDevice: true }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (url === '/api/auth/owner/login') {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }) as typeof fetch

  try {
    const status = await liveAuth.getAccessStatus()
    assert.equal(status.configured, true)
    assert.equal(status.pinSet, true)

    const pinRes = await liveAuth.unlockWithPin('246810')
    assert.equal(pinRes.ok, true)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('liveData maps /api/tasks and /api/victor/tools responses without fabricating data', async () => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.startsWith('/api/tasks')) {
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 't-1',
              kind: 'task',
              title: 'Verify live adapter',
              notes: 'From /api/tasks',
              state: 'in_progress',
              priority: 'high',
              dueAt: '2026-12-10T12:00:00.000Z',
              projectTag: 'Victor',
              recurrence: 'none',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    if (url.startsWith('/api/victor/tools')) {
      return new Response(
        JSON.stringify({
          capabilities: [
            {
              id: 'vic.memory.read',
              name: 'Read Memory',
              category: 'memory',
              description: 'Reads owner memory',
              authorityLevel: 0,
            },
          ],
          registryHealth: { 'vic.memory.read': { status: 'healthy' } },
          pendingApprovals: [],
          recentExecutions: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    }
    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404 })
  }) as typeof fetch

  try {
    const tasks = await liveData.listTasks()
    assert.equal(tasks.length, 1)
    assert.equal(tasks[0].status, 'in_progress')
    assert.equal(tasks[0].priority, 'high')

    const caps = await liveData.listCapabilities()
    assert.equal(caps.length, 1)
    assert.equal(caps[0].availability, 'available')

    const delegations = await liveData.listDelegationEvents()
    assert.deepEqual(delegations, [])
  } finally {
    globalThis.fetch = originalFetch
  }
})
