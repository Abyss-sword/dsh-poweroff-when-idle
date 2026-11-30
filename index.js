/**
 * dsh-poweroff-when-idle — Host plugin.
 *
 * Arms a Windows shutdown for the moment *every* live DSH agent is idle, so a
 * long unattended job can power the machine off when it finishes instead of
 * sitting there until morning.
 *
 * "Every session is done" is derived from the Host's own lifecycle events, not
 * from a timer the model has to remember:
 *
 * - `agent/status` carries every live agent's `idle` ⇄ `running` transition.
 *   The plugin keeps a set of running session ids; when the set empties, the
 *   quiet period starts. Anything that starts running again — a fresh user
 *   message, a follow-up turn, a subagent waking its parent — clears it.
 * - `subagent/*` and `workflow/*` start and end events touch the same clock, so
 *   work that outlives its parent's turn still postpones the shutdown.
 * - When the quiet period elapses with nothing running, the plugin spawns
 *   `shutdown.exe /s /t <n>`; the countdown belongs to the operating system,
 *   so it survives this process exiting.
 * - If work resumes while the OS countdown is pending, the plugin runs
 *   `shutdown.exe /a` and re-arms. `/poweroff-cancel` disarms for good.
 *
 * Three modes are selectable per invocation: a plain countdown (default), a
 * countdown that also force-closes blocking programs, and immediate shutdown.
 * `dryRun` logs the exact command line instead of running it.
 *
 * Nothing is armed at load time: without an explicit `/poweroff` or tool call
 * this plugin never shuts the machine down.
 */
import { execFile } from 'node:child_process'
import path from 'node:path'

export const name = 'dsh-poweroff-when-idle'
export const inject = ['tools', 'commands']

/** Selectable shutdown shapes, in the order the help text lists them. */
const MODES = ['countdown', 'force', 'immediate']

/** Same-origin JSON endpoint the sidebar panel reads and writes. */
const API_PATH = '/poweroff-when-idle/api'

/** Windows shows this text in its shutdown notification; keep it ASCII so the code page cannot garble it. */
const COMMENT = 'DeepSeek Harness finished all tasks'

const DEFAULTS = {
  /** Quiet seconds required after the last activity before the shutdown is scheduled. */
  graceSeconds: 90,
  /** Windows countdown in seconds (0 = immediately). */
  countdownSeconds: 60,
  /** An arming that never fires is dropped after this many minutes. */
  expiresMinutes: 720,
}

const SECONDS = 1_000
const MINUTE_MS = 60 * SECONDS

/**
 * Clamp an optional integer request into a sane range.
 * @param value - untrusted candidate from a tool or command argument.
 * @param min - smallest accepted value.
 * @param max - largest accepted value.
 * @param fallback - used when the candidate is not an integer.
 * @returns the accepted integer.
 */
function clampInt(value, min, max, fallback) {
  if (!Number.isInteger(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

/**
 * Build the controller that owns the arming state machine. Exported for tests:
 * the Host half wires the real clock and the real `shutdown.exe`, while a test
 * can pass a manual scheduler and a recording runner.
 * @param options - `run(argv)` executes one shutdown.exe invocation and resolves
 * with its exit facts; `log(level, message)` receives diagnostics; `pendingJobs`
 * reports background jobs the Host still runs; `now`, `setTimeout`, and
 * `clearTimeout` are injectable for deterministic tests.
 * @returns the controller API.
 */
export function createController(options = {}) {
  const run = options.run ?? (async () => ({ code: 0 }))
  const log = options.log ?? (() => {})
  const pendingJobs = options.pendingJobs ?? (() => [])
  const now = options.now ?? (() => Date.now())
  const later = options.setTimeout ?? ((fn, ms) => setTimeout(fn, ms))
  const cancelTimer = options.clearTimeout ?? ((handle) => clearTimeout(handle))

  /** Session ids whose agent is currently running. */
  const running = new Set()
  const timers = { grace: null, expiry: null }
  /**
   * Bumped by every resumed activity. `fire()` snapshots it before awaiting
   * `shutdown.exe`, so a turn that starts while the spawn is in flight still
   * aborts the countdown instead of letting it slip in after the check.
   */
  let activityEpoch = 0
  const state = {
    armed: false,
    /** `idle` waits for every session to go quiet; `clock` fires at a wall-clock time. */
    kind: 'idle',
    mode: 'countdown',
    graceSeconds: DEFAULTS.graceSeconds,
    countdownSeconds: DEFAULTS.countdownSeconds,
    expiresMinutes: DEFAULTS.expiresMinutes,
    dryRun: false,
    ignoreJobs: false,
    armedAt: 0,
    armedBy: null,
    armedSession: null,
    scheduledAt: 0,
    /** Wall-clock target of a `clock` schedule, in epoch milliseconds. */
    scheduledFor: 0,
    lastError: null,
  }

  function clearGrace() {
    if (timers.grace === null) return
    cancelTimer(timers.grace)
    timers.grace = null
  }

  function clearExpiry() {
    if (timers.expiry === null) return
    cancelTimer(timers.expiry)
    timers.expiry = null
  }

  /**
   * The `shutdown.exe` argument vector for the current mode. Mode decides the
   * flags, so this reads state instead of taking parameters.
   * @returns the argv that follows the executable path.
   */
  function shutdownArgv() {
    if (state.mode === 'immediate') return ['/s', '/t', '0', '/c', COMMENT]
    if (state.mode === 'force') return ['/s', '/f', '/t', String(state.countdownSeconds), '/c', COMMENT]
    return ['/s', '/t', String(state.countdownSeconds), '/c', COMMENT]
  }

  /**
   * One shutdown.exe invocation, normalized: a non-zero exit becomes a failure
   * with whatever text Windows supplied.
   * @param argv - argument vector after the executable path.
   * @returns whether it succeeded, the exit code, and a diagnostic message.
   */
  async function attempt(argv) {
    try {
      const outcome = (await run(argv)) ?? {}
      const code = typeof outcome.code === 'number' ? outcome.code : 0
      if (code === 0) return { ok: true, code, message: '' }
      const detail = String(outcome.stderr ?? '').trim() || String(outcome.stdout ?? '').trim()
      const reason = detail || (outcome.error?.message ?? `shutdown.exe exited with code ${code}`)
      return { ok: false, code, message: reason }
    } catch (error) {
      return { ok: false, code: -1, message: String(error?.message ?? error) }
    }
  }

  /**
   * Abort a pending OS shutdown. Exit code 1116 ("no shutdown in progress")
   * means the countdown was already gone, which is the outcome we wanted.
   * @param reason - why the abort happened, for the log.
   * @returns whether the abort was clean.
   */
  async function abortScheduled(reason) {
    if (state.scheduledAt === 0) return { ok: true, attempted: false }
    state.scheduledAt = 0
    if (state.dryRun) {
      log('info', `dry run: would abort the pending shutdown (${reason})`)
      return { ok: true, attempted: false }
    }
    const result = await attempt(['/a'])
    const ok = result.ok || result.code === 1116
    log(ok ? 'info' : 'warn', `abort pending shutdown (${reason}): ${ok ? 'ok' : result.message}`)
    return { ok, attempted: true, message: result.message }
  }

  /**
   * Drop the arming state. Does not touch a pending OS countdown; callers that
   * mean "stop everything" use `cancel()`.
   * @param reason - why the arming ended, for the log.
   */
  function disarm(reason) {
    clearGrace()
    clearExpiry()
    state.armed = false
    state.kind = 'idle'
    state.armedAt = 0
    state.armedBy = null
    state.armedSession = null
    state.dryRun = false
    state.ignoreJobs = false
    state.scheduledFor = 0
    log('info', `disarmed (${reason})`)
  }

  /**
   * Start (or restart) the quiet period that must elapse before the shutdown is
   * scheduled.
   * @param reason - event that opened the window, for the log.
   */
  function startGrace(reason) {
    clearGrace()
    const delay = state.graceSeconds * SECONDS
    timers.grace = later(() => {
      timers.grace = null
      void fire(reason)
    }, delay)
    if (typeof timers.grace?.unref === 'function') timers.grace.unref()
    log('info', `quiet period started (${state.graceSeconds}s, ${reason})`)
  }

  /**
   * The quiet period elapsed: schedule the shutdown when nothing has started
   * running again in the meantime.
   * @param reason - event that opened the window, for the log.
   */
  async function fire(reason) {
    if (!state.armed || state.kind !== 'idle' || state.scheduledAt !== 0) return
    if (running.size > 0) {
      log('info', `quiet period ended with ${running.size} session(s) running; waiting`)
      return
    }
    const jobs = state.ignoreJobs ? [] : pendingJobs()
    if (jobs.length > 0) {
      log('info', `quiet period ended with ${jobs.length} background job(s) still running; waiting`)
      startGrace('background job still running')
      return
    }
    const argv = shutdownArgv()
    if (state.dryRun) {
      log('info', `dry run: would run shutdown.exe ${argv.join(' ')} (${reason})`)
      return
    }
    const epoch = activityEpoch
    const result = await attempt(argv)
    if (activityEpoch !== epoch) {
      // Work resumed while the spawn was in flight: undo it rather than leaving
      // an untracked countdown behind.
      log('info', 'activity resumed while scheduling the shutdown; aborting it')
      await attempt(['/a'])
      return
    }
    if (result.ok) {
      state.scheduledAt = now()
      log('info', `shutdown scheduled: shutdown.exe ${argv.join(' ')}`)
      return
    }
    state.lastError = result.message
    log('warn', `could not schedule the shutdown: ${result.message}`)
    disarm('shutdown failed')
  }

  /**
   * Record activity that postpones the shutdown: clear the quiet period and, if
   * the OS countdown is already pending, abort it so it can be re-armed once
   * things settle again.
   * @param reason - what resumed, for the log.
   */
  function onActivity(reason) {
    activityEpoch += 1
    // A clock schedule is deliberately unconditional: the user picked a time and
    // work that resumes must not push it back.
    if (state.kind !== 'idle') return
    clearGrace()
    if (state.scheduledAt !== 0) void abortScheduled(reason)
  }

  /**
   * Nothing is running: open the quiet period when armed.
   */
  function onQuiet() {
    if (!state.armed || state.kind !== 'idle' || state.scheduledAt !== 0) return
    if (running.size > 0) return
    startGrace('all sessions idle')
  }

  /**
   * Arm the shutdown. Re-arming keeps the previous mode and limits unless the
   * request overrides them.
   * @param request - mode, limits, and dry-run flag from a tool or command.
   * @returns the new state.
   */
  function arm(request = {}) {
    state.armed = true
    state.mode = MODES.includes(request.mode) ? request.mode : state.mode
    state.graceSeconds = clampInt(request.graceSeconds, 5, 86_400, state.graceSeconds)
    state.countdownSeconds = clampInt(request.countdownSeconds, 0, 3_600, state.countdownSeconds)
    state.expiresMinutes = clampInt(request.expiresMinutes, 1, 10_080, state.expiresMinutes)
    if (request.dryRun === true) state.dryRun = true
    if (request.ignoreJobs === true) state.ignoreJobs = true
    state.armedAt = now()
    state.armedBy = request.by ?? 'tool'
    state.armedSession = request.sessionId ?? null
    state.lastError = null

    // A tool call runs inside its agent's turn, so count that session even when
    // the plugin loaded after the turn started and never saw its `running`
    // transition. The turn's own `idle` transition removes it again.
    if (state.armedBy === 'tool' && typeof state.armedSession === 'string' && state.armedSession.length > 0) {
      running.add(state.armedSession)
    }

    clearExpiry()
    timers.expiry = later(() => {
      timers.expiry = null
      // Cancel, not just disarm: a blocked countdown left pending by Windows
      // must not outlive the arming that produced it.
      void cancel('arm window expired')
    }, state.expiresMinutes * MINUTE_MS)
    if (typeof timers.expiry?.unref === 'function') timers.expiry.unref()

    if (running.size === 0) startGrace('armed while idle')
    else clearGrace()
    log('info', `armed (${state.mode}, grace ${state.graceSeconds}s) by ${state.armedBy}`)
    return status()
  }

  /**
   * Schedule the shutdown at a wall-clock instant instead of on idleness. The
   * remaining delay is handed to Windows, so the timer survives this process
   * exiting; only an explicit cancel stops it.
   * @param request - `at` epoch milliseconds in the future, plus force and dry-run.
   * @returns the new state; `lastError` explains a refused target.
   */
  async function armAt(request = {}) {
    state.lastError = null
    const at = Number(request.at)
    if (!Number.isFinite(at) || at <= now()) {
      state.lastError = '定时关机需要一个未来的时间点'
      return status()
    }
    const mode = request.mode === 'force' ? 'force' : 'countdown'
    const delaySeconds = Math.min(315_359_999, Math.max(0, Math.ceil((at - now()) / SECONDS)))
    const argv = mode === 'force'
      ? ['/s', '/f', '/t', String(delaySeconds), '/c', COMMENT]
      : ['/s', '/t', String(delaySeconds), '/c', COMMENT]
    const dryRun = request.dryRun === true

    clearGrace()
    clearExpiry()
    state.armed = true
    state.kind = 'clock'
    state.mode = mode
    state.dryRun = dryRun
    state.armedAt = now()
    state.armedBy = request.by ?? 'panel'
    state.armedSession = request.sessionId ?? null
    state.scheduledFor = at
    state.scheduledAt = 0

    if (dryRun) {
      log('info', `dry run: would schedule shutdown at ${new Date(at).toISOString()} (${argv.join(' ')})`)
      return status()
    }
    const result = await attempt(argv)
    if (!result.ok) {
      state.lastError = result.message
      log('warn', `could not schedule the shutdown at ${new Date(at).toISOString()}: ${result.message}`)
      disarm('clock schedule failed')
      return status()
    }
    state.scheduledAt = now()
    log('info', `shutdown scheduled for ${new Date(at).toISOString()} (${argv.join(' ')})`)
    return status()
  }

  /**
   * Stop everything: abort a pending countdown and drop the arming.
   * @param reason - why, for the log.
   * @returns the abort outcome plus whether anything had been armed.
   */
  async function cancel(reason) {
    const wasArmed = state.armed
    const aborted = await abortScheduled(reason)
    disarm(reason)
    return { wasArmed, aborted }
  }

  /**
   * @returns a plain snapshot of the controller state for tools and commands.
   */
  function status() {
    let jobs = []
    try {
      jobs = pendingJobs()
    } catch {
      // A missing or failing job registry must not hide the arming state.
    }
    return {
      armed: state.armed,
      kind: state.kind,
      mode: state.mode,
      graceSeconds: state.graceSeconds,
      countdownSeconds: state.countdownSeconds,
      expiresMinutes: state.expiresMinutes,
      dryRun: state.dryRun,
      ignoreJobs: state.ignoreJobs,
      runningSessions: running.size,
      runningJobs: jobs.length,
      runningJobDetails: jobs.slice(0, 5).map((job) => ({
        id: String(job.id ?? ''),
        kind: String(job.kind ?? ''),
        status: String(job.status ?? ''),
        owner: job.owner === undefined ? null : String(job.owner),
      })),
      scheduled: state.scheduledAt !== 0,
      scheduledAt: state.scheduledAt || null,
      scheduledFor: state.scheduledFor || null,
      armedAt: state.armedAt || null,
      armedBy: state.armedBy,
      lastError: state.lastError,
    }
  }

  /**
   * Feed one `agent/status` event into the running set.
   * @param payload - `{ agent, status }` as the Host dispatches it.
   */
  function onAgentStatus(payload) {
    const id = payload?.agent?.id
    if (typeof id !== 'string' || id.length === 0) return
    if (payload.status === 'running') {
      running.add(id)
      onActivity('an agent started running')
      return
    }
    running.delete(id)
    if (running.size === 0) onQuiet()
  }

  /**
   * Drop a disposed agent so it cannot keep the shutdown waiting forever.
   * @param id - the session/agent id.
   */
  function forget(id) {
    if (typeof id !== 'string' || id.length === 0) return
    running.delete(id)
    if (running.size === 0) onQuiet()
  }

  /**
   * Release every timer; registrations are owned by the plugin context.
   */
  function dispose() {
    clearGrace()
    clearExpiry()
  }

  return {
    arm,
    armAt,
    cancel,
    status,
    onAgentStatus,
    onActivity,
    onQuiet,
    forget,
    dispose,
  }
}

/**
 * Locate the Windows shutdown utility through the real system root, so a
 * scrubbed PATH cannot silently change which binary runs.
 * @returns the absolute path, or the bare name on non-Windows hosts.
 */
function shutdownPath() {
  if (process.platform !== 'win32') return 'shutdown'
  const root = process.env.SystemRoot ?? process.env.windir ?? 'C:\\Windows'
  return path.join(root, 'System32', 'shutdown.exe')
}

/**
 * Run one `shutdown.exe` invocation and normalize its exit facts.
 * @param argv - argument vector after the executable path.
 * @returns exit code and captured output.
 */
function execShutdown(argv) {
  return new Promise((resolve) => {
    execFile(
      shutdownPath(),
      argv,
      { windowsHide: true, timeout: 20_000, encoding: 'utf8' },
      (error, stdout, stderr) => {
        const code = error === null ? 0 : typeof error.code === 'number' ? error.code : 1
        resolve({ code, stdout: stdout ?? '', stderr: stderr ?? '', error })
      },
    )
  })
}

/**
 * Background jobs the Host still runs across every live session. The `jobs`
 * registry fences reads by owner, so this asks once per live agent and
 * de-duplicates the unowned entries each call also returns.
 *
 * Only owner-bound jobs count: unowned entries come from unscoped maintenance
 * work that no session is waiting on, and blocking the shutdown on those would
 * leave the plugin armed forever.
 * @param ctx - the plugin context.
 * @returns running or stopping jobs, or an empty list when no registry is mounted.
 */
function collectRunningJobs(ctx) {
  try {
    const jobs = ctx.get('jobs')
    const agents = ctx.get('agents')
    if (jobs === undefined || agents === undefined) return []
    const seen = new Map()
    for (const agent of agents.list()) {
      for (const job of jobs.list(agent.id) ?? []) {
        if (job.owner === undefined) continue
        if (job.status !== 'running' && job.status !== 'stopping') continue
        seen.set(job.id, job)
      }
    }
    return [...seen.values()]
  } catch {
    return []
  }
}

/**
 * Human label for a mode, used by both the tool results and the command text.
 * @param status - controller snapshot.
 * @returns a Chinese one-line description.
 */
function modeLabel(status) {
  if (status.mode === 'immediate') return '立即关机（无倒计时）'
  if (status.mode === 'force') return `${status.countdownSeconds} 秒倒计时并强制关闭其他程序`
  return `${status.countdownSeconds} 秒倒计时，可用 /poweroff-cancel 取消`
}

/**
 * Render a controller snapshot for a model-facing tool result or a command
 * result. Both surfaces show the same sentence, so they cannot drift.
 * @param status - controller snapshot.
 * @returns a user-readable Chinese summary.
 */
function renderStatus(status) {
  if (status.kind === 'clock') {
    const when = status.scheduledFor === null || status.scheduledFor === undefined
      ? '未知时间'
      : new Date(status.scheduledFor).toLocaleString('zh-CN', { hour12: false })
    if (status.scheduled) {
      return `定时关机已排定：${when} 执行${status.dryRun ? '（演练，不会真的关机）' : ''}。要取消用 /poweroff-cancel。`
    }
    if (status.armed) {
      return `已开启定时关机（演练模式）：计划 ${when} 执行，只记录命令、不会真的关机。`
    }
    return status.lastError
      ? `未开启定时关机：${status.lastError}。`
      : '未开启定时关机。'
  }
  if (status.scheduled) {
    return `关机已排定：${modeLabel(status)}。期间只要有任何会话重新开始工作，关机就会被撤销并重新等待；/poweroff-cancel 可彻底取消。`
  }
  if (!status.armed) {
    return status.lastError
      ? `未开启：上次执行关机失败（${status.lastError}）。`
      : '未开启：不会有任何自动关机。用 /poweroff 开启。'
  }
  // Background jobs still postpone the shutdown unless this arming ignores them.
  const blockedByJobs = status.ignoreJobs ? 0 : status.runningJobs
  const busy = []
  if (status.runningSessions > 0) busy.push(`${status.runningSessions} 个会话在运行`)
  if (blockedByJobs > 0) busy.push(`${blockedByJobs} 个后台任务在跑`)
  const waiting = busy.length > 0 ? `当前还有 ${busy.join('、')}，全部结束后` : '当前已全部空闲，'
  const dryRun = status.dryRun ? '（演练模式：只记录命令，不会真的关机）' : ''
  const jobDetail =
    blockedByJobs > 0
      ? `（后台任务：${status.runningJobDetails.map((job) => `${job.kind} ${job.id}`).join('、')}）`
      : status.ignoreJobs && status.runningJobs > 0
        ? `（已忽略 ${status.runningJobs} 个后台任务）`
        : ''
  return `已开启：${waiting}再等 ${status.graceSeconds} 秒无活动就执行「${modeLabel(status)}」${dryRun}${jobDetail}。开启后 ${status.expiresMinutes} 分钟未触发会自动失效；/poweroff-cancel 取消。`
}

/**
 * The next occurrence of a local wall-clock time: today when it is still ahead,
 * otherwise tomorrow.
 * @param hours - 0..23 local hour.
 * @param minutes - 0..59 local minute.
 * @param base - reference instant, defaulting to now.
 * @returns epoch milliseconds.
 */
function nextClockTime(hours, minutes, base = Date.now()) {
  const target = new Date(base)
  target.setHours(hours, minutes, 0, 0)
  let at = target.getTime()
  if (at <= base) at += 24 * 60 * 60 * 1000
  return at
}

/**
 * Accept `HH:MM` (today or tomorrow, whichever is next) or any ISO 8601 instant.
 * @param input - the model- or user-supplied time.
 * @returns epoch milliseconds, or null when the value cannot be read.
 */
function parseClockInput(input) {
  if (typeof input !== 'string') return null
  const trimmed = input.trim()
  const clock = /^(\d{1,2}):(\d{2})$/u.exec(trimmed)
  if (clock !== null) {
    const hours = Number(clock[1])
    const minutes = Number(clock[2])
    if (hours > 23 || minutes > 59) return null
    return nextClockTime(hours, minutes)
  }
  const parsed = Date.parse(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Parse the raw text after `/poweroff`.
 * @param rawInput - everything the user typed after the command name.
 * @returns either an error message or the arm request.
 */
function parseArmArgs(rawInput) {
  const clock = /^at\s+(\d{1,2}):(\d{2})$/iu.exec(rawInput.trim())
  if (clock !== null) {
    const hours = Number(clock[1])
    const minutes = Number(clock[2])
    if (hours > 23 || minutes > 59) return { error: '时间格式应为 /poweroff at HH:MM' }
    return { request: { at: nextClockTime(hours, minutes) } }
  }
  const request = {}
  for (const token of rawInput.trim().split(/\s+/u).filter(Boolean)) {
    const lower = token.toLowerCase()
    if (MODES.includes(lower)) {
      request.mode = lower
      continue
    }
    if (lower === '--dry-run' || lower === 'test' || lower === '演练') {
      request.dryRun = true
      continue
    }
    if (lower === '--ignore-jobs' || lower === 'ignore-jobs') {
      request.ignoreJobs = true
      continue
    }
    const grace = /^(?:--)?grace=(\d+)$/u.exec(lower)
    if (grace !== null) {
      request.graceSeconds = Number(grace[1])
      continue
    }
    if (/^\d+$/u.test(lower)) {
      request.countdownSeconds = Number(lower)
      continue
    }
    return { error: `无法识别的参数「${token}」。用法：/poweroff [countdown|force|immediate] [倒计时秒数] [--dry-run] [--ignore-jobs]` }
  }
  return { request }
}

/**
 * Write one uncacheable JSON response.
 * @param res - the HTTP response.
 * @param status - the HTTP status code.
 * @param value - the JSON body.
 */
function sendJson(res, status, value) {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': String(Buffer.byteLength(body)),
  })
  res.end(body)
}

/**
 * Read one bounded JSON request body.
 * @param req - the HTTP request.
 * @param limit - largest accepted body in bytes.
 * @returns the parsed value, or `{}` for an empty body.
 */
function readJsonBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        resolve(chunks.length === 0 ? {} : JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}

/**
 * Whether a mutating request may have come from another site.
 *
 * The desktop page posts with `Origin: dsh-app://app`, which *is* this app; a
 * browser labels a file page or sandboxed frame `null`; and any http(s) origin
 * whose host differs from this Host is a cross-site request.
 * @param origin - the request's `Origin` header.
 * @param host - the request's `Host` header.
 * @returns true when the request must be refused.
 */
function isForeignOrigin(origin, host) {
  if (typeof origin !== 'string' || origin === '') return false
  if (origin === 'null') return true
  let parsed = null
  try {
    parsed = new URL(origin)
  } catch {
    return true
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false
  return parsed.host !== host
}

/**
 * The sidebar panel's same-origin API. It drives the same controller as the
 * tools and commands, so the panel, the commands, and the agent cannot drift.
 *
 * The route is anonymous because the desktop page reaches it without the API
 * credential; a browser form post cannot set `application/json`, and any request
 * carrying a foreign `Origin` is refused, so a website cannot arm a shutdown.
 * @param options - the shared controller plus the platform refusal text.
 * @returns one HTTP handler for the route.
 */
function createApiHandler(options) {
  const { controller, supported, unsupported } = options
  return async (req, res) => {
    if (req.method === 'GET') {
      sendJson(res, 200, { ok: true, supported, status: controller.status() })
      return
    }
    if (req.method !== 'POST') {
      res.writeHead(405, { allow: 'GET, POST' })
      res.end()
      return
    }
    const contentType = String(req.headers['content-type'] ?? '').toLowerCase()
    if (!contentType.startsWith('application/json')) {
      sendJson(res, 415, { ok: false, error: 'expected application/json' })
      return
    }
    if (isForeignOrigin(req.headers.origin, req.headers.host)) {
      sendJson(res, 403, { ok: false, error: 'cross-origin request refused' })
      return
    }
    if (!supported) {
      sendJson(res, 200, { ok: false, supported: false, message: unsupported, status: controller.status() })
      return
    }

    let body
    try {
      body = await readJsonBody(req)
    } catch (error) {
      sendJson(res, 400, { ok: false, error: String(error?.message ?? error) })
      return
    }

    const action = body?.action
    if (action === 'status') {
      sendJson(res, 200, { ok: true, supported, status: controller.status() })
      return
    }
    if (action === 'cancel') {
      const result = await controller.cancel('sidebar panel')
      const status = controller.status()
      const failed = result.aborted.attempted && !result.aborted.ok
      sendJson(res, 200, {
        ok: !failed,
        supported,
        status,
        message: failed ? `已关闭，但撤销系统倒计时失败：${result.aborted.message}` : '已关闭自动关机并撤销倒计时，不会自动关机了。',
      })
      return
    }
    if (action === 'arm') {
      const status = body?.kind === 'clock'
        ? await controller.armAt({
          at: body?.at,
          mode: body?.mode,
          dryRun: body?.dryRun === true,
          by: 'panel',
        })
        : controller.arm({
          mode: body?.mode,
          graceSeconds: body?.graceSeconds,
          countdownSeconds: body?.countdownSeconds,
          expiresMinutes: body?.expiresMinutes,
          dryRun: body?.dryRun === true,
          ignoreJobs: body?.ignoreJobs === true,
          by: 'panel',
        })
      sendJson(res, 200, { ok: status.lastError === null, supported, status, message: renderStatus(status) })
      return
    }
    sendJson(res, 400, { ok: false, error: 'unknown action' })
  }
}

/** Model-facing schema for `poweroff_when_idle`. */
const ARM_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    mode: {
      type: 'string',
      enum: MODES,
      description:
        'countdown (default) shows a Windows countdown that a blocking app can stall; force adds /f so other programs are closed; immediate shuts down at once.',
    },
    grace_seconds: {
      type: 'integer',
      minimum: 5,
      maximum: 86400,
      description: 'Quiet seconds required after the last activity before the shutdown is scheduled (default 90).',
    },
    countdown_seconds: {
      type: 'integer',
      minimum: 0,
      maximum: 3600,
      description: 'Windows countdown before shutdown (default 60; 0 means now).',
    },
    expires_minutes: {
      type: 'integer',
      minimum: 1,
      maximum: 10080,
      description: 'Drop an arming that never fires after this many minutes (default 720).',
    },
    dry_run: {
      type: 'boolean',
      description: 'Arm but only log the command line instead of shutting the machine down.',
    },
    ignore_background_jobs: {
      type: 'boolean',
      description:
        'Do not wait for background jobs (for example a dev server started with run_in_background). Use it when the user wants the shutdown to ignore those.',
    },
  },
}

/** Model-facing schema for `poweroff_control`. */
const CONTROL_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  properties: {
    action: {
      type: 'string',
      enum: ['status', 'cancel'],
      description: 'status reports the arming; cancel aborts a pending countdown and disarms.',
    },
  },
}

export function apply(ctx) {
  // The whole plugin is a Windows shutdown call; arming anywhere else would only
  // fail 90 seconds later, so refuse up front instead.
  const supported = process.platform === 'win32'
  const UNSUPPORTED = '此插件仅支持 Windows：当前平台没有可用的 shutdown.exe，未做任何改动。'

  const log = (level, message) => {
    const line = `[poweroff-when-idle] ${message}`
    try {
      if (level === 'warn') ctx.logger?.warn?.(line)
      else ctx.logger?.info?.(line)
    } catch {
      // Diagnostics must never break the arming path.
    }
  }

  const controller = createController({
    log,
    run: (argv) => execShutdown(argv),
    pendingJobs: () => collectRunningJobs(ctx),
  })

  ctx.effect(() => () => controller.dispose())

  ctx.on('agent/status', (payload) => controller.onAgentStatus(payload))
  ctx.on('agent/disposed', (payload) => controller.forget(payload?.agent?.id))
  ctx.on('subagent/start', () => controller.onActivity('a subagent started'))
  ctx.on('subagent/end', () => controller.onActivity('a subagent finished'))
  ctx.on('workflow/start', () => controller.onActivity('a workflow started'))
  ctx.on('workflow/end', () => controller.onActivity('a workflow finished'))

  ctx.tools.register({
    name: 'poweroff_when_idle',
    description:
      'Arm an automatic Windows shutdown for the moment every DSH session becomes idle. Call it only when the user asks the computer to power off after the current work finishes. The machine stays up while any session, subagent, or workflow is running, and any activity that resumes during the countdown aborts it and re-arms.',
    parameters: ARM_PARAMETERS,
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: String(value?.message ?? '') }],
    },
    async execute(args, exec) {
      if (!supported) return { armed: false, supported: false, message: UNSUPPORTED }
      const request = args ?? {}
      const status = controller.arm({
        mode: request.mode,
        graceSeconds: request.grace_seconds,
        countdownSeconds: request.countdown_seconds,
        expiresMinutes: request.expires_minutes,
        dryRun: request.dry_run === true,
        ignoreJobs: request.ignore_background_jobs === true,
        by: 'tool',
        sessionId: exec?.agent?.id,
      })
      return { ...status, message: renderStatus(status) }
    },
  })

  ctx.tools.register({
    name: 'poweroff_at',
    description:
      'Schedule a Windows shutdown at a local wall-clock time, independent of session idleness. Use it when the user names a time ("shut down at 23:30") instead of asking to power off after the work finishes. Cancel with poweroff_control.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        time: {
          type: 'string',
          description: 'Local time as HH:MM (24-hour), or an ISO 8601 instant.',
        },
        mode: {
          type: 'string',
          enum: ['countdown', 'force'],
          description: 'force adds /f so other programs are closed at the target time.',
        },
        dry_run: {
          type: 'boolean',
          description: 'Validate the time and log the command line without scheduling anything.',
        },
      },
      required: ['time'],
    },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: String(value?.message ?? '') }],
    },
    async execute(args) {
      if (!supported) return { armed: false, supported: false, message: UNSUPPORTED }
      const at = parseClockInput(args?.time)
      if (at === null) {
        return {
          armed: false,
          supported: true,
          message: `无法解析时间「${String(args?.time ?? '')}」：请给 HH:MM（24 小时制）或 ISO 8601 时间。`,
        }
      }
      const status = await controller.armAt({
        at,
        mode: args?.mode,
        dryRun: args?.dry_run === true,
        by: 'tool',
      })
      return { ...status, supported, message: renderStatus(status) }
    },
  })

  ctx.tools.register({
    name: 'poweroff_control',
    description:
      'Inspect or cancel the armed automatic shutdown. Use action "status" to report whether a shutdown is armed or scheduled, and "cancel" when the user no longer wants the computer to power off.',
    parameters: CONTROL_PARAMETERS,
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: String(value?.message ?? '') }],
    },
    async execute(args) {
      const action = args?.action === 'cancel' ? 'cancel' : 'status'
      if (!supported && action === 'status') {
        return { armed: false, supported: false, message: UNSUPPORTED }
      }
      if (action === 'cancel') {
        const result = await controller.cancel('tool request')
        const status = controller.status()
        const head = result.wasArmed ? '已关闭自动关机' : '本来就没有开启'
        const tail = result.aborted.attempted && !result.aborted.ok ? `；撤销倒计时失败：${result.aborted.message}` : ''
        return { ...status, supported, cancelled: true, message: `${head}${tail}。${renderStatus(status)}` }
      }
      const status = controller.status()
      return { ...status, supported, message: renderStatus(status) }
    },
  })

  ctx.commands.register({
    name: 'poweroff',
    description: 'Arm an automatic shutdown for when every DSH session goes idle',
    input: { hint: '[countdown|force|immediate] [倒计时秒数] [--dry-run] [--ignore-jobs]' },
    handler: async (invocation) => {
      if (!supported) return { kind: 'error', text: UNSUPPORTED }
      const parsed = parseArmArgs(invocation.rawInput ?? '')
      if (parsed.error !== undefined) return { kind: 'error', text: parsed.error }
      if (parsed.request.at !== undefined) {
        const status = await controller.armAt({
          at: parsed.request.at,
          by: 'command',
          sessionId: invocation.agent?.id,
        })
        return { kind: status.lastError === null ? 'success' : 'error', text: renderStatus(status) }
      }
      const status = controller.arm({ ...parsed.request, by: 'command', sessionId: invocation.agent?.id })
      return { kind: 'success', text: renderStatus(status) }
    },
  })

  ctx.commands.register({
    name: 'poweroff-cancel',
    description: 'Cancel the armed automatic shutdown and abort any pending countdown',
    handler: async () => {
      const result = await controller.cancel('command')
      const status = controller.status()
      if (!result.wasArmed) return { kind: 'success', text: '没有正在等待的自动关机，未做改动。' }
      const failed = result.aborted.attempted && !result.aborted.ok
      return {
        kind: failed ? 'error' : 'success',
        text: failed
          ? `已关闭，但撤销系统倒计时失败：${result.aborted.message}。请立即运行 shutdown /a 手动撤销。`
          : '已关闭自动关机并撤销倒计时，不会自动关机了。',
      }
    },
  })

  ctx.commands.register({
    name: 'poweroff-status',
    description: 'Show whether an automatic shutdown is armed or scheduled',
    handler: () => ({ kind: 'success', text: renderStatus(controller.status()) }),
  })

  // The sidebar panel talks to the same controller over a same-origin route; a
  // profile without the web carrier (CLI only) simply has no panel. The service
  // may activate after this plugin, so wait for it instead of reading it once.
  ctx.inject(['webServer'], (scope) => {
    const handler = createApiHandler({ controller, supported, unsupported: UNSUPPORTED })
    scope.effect(() => scope.webServer.register({ kind: 'exact', path: API_PATH, auth: 'anonymous', handler }))
    log('info', `panel API ready at ${API_PATH}`)
  })

  log('info', 'ready: /poweroff arms the shutdown, /poweroff-cancel aborts it')
}
