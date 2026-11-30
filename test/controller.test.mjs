/**
 * Behaviour tests for the arming state machine. They drive the controller with
 * a manual scheduler and a recording runner, so no Windows shutdown is ever
 * requested and no test waits on real time.
 */
import test from 'node:test'
import assert from 'node:assert/strict'

import { createController } from '../index.js'

const COMMENT = 'DeepSeek Harness finished all tasks'

/** Minimal fake clock: every timer is due after its own delay. */
function createScheduler() {
  let seq = 0
  const pending = new Map()
  return {
    setTimeout(fn, ms) {
      const handle = { id: ++seq, fn, due: ms }
      pending.set(handle, true)
      return handle
    },
    clearTimeout(handle) {
      pending.delete(handle)
    },
    count() {
      return pending.size
    },
    async advance(ms) {
      const due = [...pending.keys()].filter((handle) => handle.due <= ms).sort((a, b) => a.due - b.due)
      for (const handle of due) {
        pending.delete(handle)
        handle.fn()
      }
      await settle()
      return due.length
    },
  }
}

/** Let the controller's async `fire`/`abortScheduled` chains finish. */
async function settle() {
  await new Promise((resolve) => setImmediate(resolve))
  await new Promise((resolve) => setImmediate(resolve))
}

/** A runner that records argv and never touches the operating system. */
function createRunner(code = 0) {
  const calls = []
  return {
    calls,
    async run(argv) {
      calls.push(argv)
      return { code, stdout: '', stderr: code === 0 ? '' : 'denied' }
    },
  }
}

/** Build a controller wired to the fake clock and runner. */
function createHarness(options = {}) {
  const scheduler = createScheduler()
  const runner = createRunner(options.code)
  const logs = []
  const controller = createController({
    run: runner.run,
    log: (level, message) => logs.push(`${level}: ${message}`),
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
    pendingJobs: options.pendingJobs,
  })
  return { controller, scheduler, runner, logs }
}

test('arms while idle and schedules the countdown after the quiet period', async () => {
  const { controller, scheduler, runner } = createHarness()
  const status = controller.arm({})
  assert.equal(status.armed, true)
  assert.equal(status.mode, 'countdown')
  assert.equal(scheduler.count(), 2, 'quiet period plus arming expiry are pending')

  await scheduler.advance(90_000)

  assert.deepEqual(runner.calls, [['/s', '/t', '60', '/c', COMMENT]])
  assert.equal(controller.status().scheduled, true)
})

test('waits for running sessions, then schedules once the last one idles', async () => {
  const { controller, scheduler, runner } = createHarness()
  controller.onAgentStatus({ agent: { id: 'session-a' }, status: 'running' })
  const armed = controller.arm({})
  assert.equal(armed.runningSessions, 1)
  assert.equal(scheduler.count(), 1, 'only the arming expiry is pending')

  controller.onAgentStatus({ agent: { id: 'session-a' }, status: 'idle' })
  await scheduler.advance(90_000)
  assert.deepEqual(runner.calls, [['/s', '/t', '60', '/c', COMMENT]])
})

test('activity during the quiet period postpones the shutdown', async () => {
  const { controller, scheduler, runner } = createHarness()
  controller.arm({})
  await scheduler.advance(50_000)
  assert.equal(runner.calls.length, 0)

  controller.onAgentStatus({ agent: { id: 'session-b' }, status: 'running' })
  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 0, 'the restarted clock has not elapsed yet')

  controller.onAgentStatus({ agent: { id: 'session-b' }, status: 'idle' })
  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 1)
})

test('resumed activity aborts a pending system countdown and re-arms', async () => {
  const { controller, scheduler, runner } = createHarness()
  controller.arm({})
  await scheduler.advance(90_000)
  assert.equal(runner.calls.at(-1)[0], '/s')

  controller.onAgentStatus({ agent: { id: 'session-c' }, status: 'running' })
  await settle()
  assert.deepEqual(runner.calls.at(-1), ['/a'])
  assert.equal(controller.status().scheduled, false)
  assert.equal(controller.status().armed, true, 'still armed, waiting for the next quiet period')
})

test('cancel aborts the countdown and disarms', async () => {
  const { controller, scheduler, runner } = createHarness()
  controller.arm({})
  await scheduler.advance(90_000)

  const result = await controller.cancel('test')
  assert.equal(result.wasArmed, true)
  assert.deepEqual(runner.calls.at(-1), ['/a'])
  assert.equal(controller.status().armed, false)
  assert.equal(controller.status().scheduled, false)
})

test('force mode adds /f and immediate mode shuts down now', async () => {
  const forced = createHarness()
  forced.controller.arm({ mode: 'force' })
  await forced.scheduler.advance(90_000)
  assert.deepEqual(forced.runner.calls, [['/s', '/f', '/t', '60', '/c', COMMENT]])

  const immediate = createHarness()
  immediate.controller.arm({ mode: 'immediate' })
  await immediate.scheduler.advance(90_000)
  assert.deepEqual(immediate.runner.calls, [['/s', '/t', '0', '/c', COMMENT]])
})

test('dry run logs the command instead of executing it', async () => {
  const { controller, scheduler, runner, logs } = createHarness()
  controller.arm({ dryRun: true })
  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 0)
  assert.equal(controller.status().scheduled, false)
  assert.ok(logs.some((line) => line.includes('dry run: would run shutdown.exe /s /t 60')))
})

test('a background job keeps postponing the shutdown', async () => {
  let running = [{ id: 'bash-1', kind: 'bash', status: 'running', owner: 'session-a' }]
  const { controller, scheduler, runner } = createHarness({ pendingJobs: () => running })
  controller.arm({})
  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 0, 'the job blocked the shutdown')
  assert.equal(controller.status().runningJobs, 1)

  running = []
  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 1)
})

test('ignore_jobs lets the shutdown proceed past a long-lived background job', async () => {
  const running = [{ id: 'pwsh-1', kind: 'pwsh', status: 'running', owner: 'session-a' }]
  const { controller, scheduler, runner } = createHarness({ pendingJobs: () => running })
  controller.arm({ ignoreJobs: true })
  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 1)
  assert.equal(controller.status().runningJobs, 1, 'still reported, just not blocking')
  assert.equal(controller.status().ignoreJobs, true)
})

test('a tool call counts its own session even when the plugin loaded mid-turn', async () => {
  const { controller, scheduler, runner } = createHarness()
  const armed = controller.arm({ by: 'tool', sessionId: 'session-late' })
  assert.equal(armed.runningSessions, 1, 'the arming turn itself is running')

  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 0, 'nothing is scheduled while the turn is open')

  controller.onAgentStatus({ agent: { id: 'session-late' }, status: 'idle' })
  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 1)
})

test('a failed shutdown disarms and reports the reason', async () => {
  const { controller, scheduler } = createHarness({ code: 5 })
  controller.arm({})
  await scheduler.advance(90_000)
  assert.equal(controller.status().armed, false)
  assert.equal(controller.status().lastError, 'denied')
})

test('an unused arming expires', async () => {
  const { controller, scheduler } = createHarness()
  controller.onAgentStatus({ agent: { id: 'session-d' }, status: 'running' })
  controller.arm({ expiresMinutes: 1 })
  await scheduler.advance(60_000)
  assert.equal(controller.status().armed, false)
})

test('activity during the spawn aborts the countdown that was in flight', async () => {
  const scheduler = createScheduler()
  const calls = []
  let release = () => {}
  const controller = createController({
    run(argv) {
      calls.push(argv)
      if (argv[0] === '/a') return Promise.resolve({ code: 0 })
      return new Promise((resolve) => {
        release = () => resolve({ code: 0 })
      })
    },
    log: () => {},
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
  })

  controller.arm({})
  await scheduler.advance(90_000)
  assert.deepEqual(calls, [['/s', '/t', '60', '/c', COMMENT]], 'the schedule is still in flight')

  // The turn resumes before shutdown.exe answers.
  controller.onAgentStatus({ agent: { id: 'session-late' }, status: 'running' })
  release()
  await settle()

  assert.deepEqual(calls.at(-1), ['/a'], 'the just-scheduled countdown is undone')
  assert.equal(controller.status().scheduled, false)
  assert.equal(controller.status().armed, true)
})

test('a clock schedule uses the remaining delay and ignores later activity', async () => {
  const scheduler = createScheduler()
  const runner = createRunner()
  const controller = createController({
    run: runner.run,
    log: () => {},
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
    now: () => 1_000_000,
  })

  const at = 1_000_000 + 3_600_000
  const status = await controller.armAt({ at, by: 'panel' })
  assert.equal(status.kind, 'clock')
  assert.equal(status.armed, true)
  assert.equal(status.scheduledFor, at)
  assert.deepEqual(runner.calls, [['/s', '/t', '3600', '/c', COMMENT]])

  // A session starting work must not push a wall-clock schedule back.
  controller.onAgentStatus({ agent: { id: 'session-x' }, status: 'running' })
  await settle()
  assert.deepEqual(runner.calls.at(-1), ['/s', '/t', '3600', '/c', COMMENT])
  assert.equal(controller.status().scheduled, true)
})

test('a clock schedule refuses a time that already passed', async () => {
  const { controller } = createHarness()
  const status = await controller.armAt({ at: Date.now() - 1_000 })
  assert.equal(status.armed, false)
  assert.equal(typeof status.lastError, 'string')
  assert.ok(status.lastError.length > 0)
})

test('cancel clears a clock schedule', async () => {
  const scheduler = createScheduler()
  const runner = createRunner()
  const controller = createController({
    run: runner.run,
    log: () => {},
    setTimeout: scheduler.setTimeout,
    clearTimeout: scheduler.clearTimeout,
    now: () => 1_000_000,
  })
  await controller.armAt({ at: 1_000_000 + 60_000 })
  const result = await controller.cancel('test')
  assert.equal(result.wasArmed, true)
  assert.deepEqual(runner.calls.at(-1), ['/a'])
  assert.equal(controller.status().armed, false)
  assert.equal(controller.status().kind, 'idle')
})

test('a disposed agent cannot hold the shutdown forever', async () => {
  const { controller, scheduler, runner } = createHarness()
  controller.onAgentStatus({ agent: { id: 'session-e' }, status: 'running' })
  controller.arm({})
  controller.forget('session-e')
  controller.forget('session-e')
  await scheduler.advance(90_000)
  assert.equal(runner.calls.length, 1)
})
