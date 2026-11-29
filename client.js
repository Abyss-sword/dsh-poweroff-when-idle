/**
 * Client half of dsh-poweroff-when-idle.
 *
 * Registers a sidebar panel icon and the main panel it selects. The panel is a
 * thin form over the Host's same-origin JSON API, so the sidebar, the slash
 * commands, and the agent tools all drive one arming state machine.
 */
window.__ModuleLoader__.load({
  id: 'dsh-poweroff-when-idle',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const API = '/poweroff-when-idle/api'
    const PANEL_ID = 'poweroff-when-idle'
    const POLL_MS = 2000

    const TEXT = {
      zh: {
        title: '空闲后自动关机',
        subtitle: '所有 DSH 会话空闲下来后执行 Windows 关机',
        off: '未武装',
        armed: '已武装',
        scheduled: '关机已排定',
        offHint: '不会有任何自动关机。',
        armedHint: (seconds) => `全部会话空闲 ${seconds} 秒后执行关机。`,
        scheduledHint: (seconds) => `Windows 正在倒计时，约 ${seconds} 秒后关机。`,
        mode: '关机方式',
        modeCountdown: '倒计时',
        modeForce: '强制',
        modeImmediate: '立即',
        modeHint: '倒计时不强制关闭其他程序；强制会加 /f；立即没有取消窗口。',
        grace: '静默等待（秒）',
        countdown: '倒计时（秒）',
        dryRun: '演练模式（只记录命令，不真的关机）',
        ignoreJobs: '忽略后台任务（例如 dev server）',
        jobsBlock: '后台任务仍在运行，会推迟关机；需要忽略就勾选上一项。',
        arm: '武装',
        cancel: '取消',
        busy: '处理中…',
        loading: '读取状态…',
        unreachable: '读不到宿主状态，稍后重试。',
        sessions: (n) => `正在运行的会话：${n}`,
        jobs: (n) => `正在运行的后台任务：${n}`,
        expires: (minutes) => `武装 ${minutes} 分钟后自动失效`,
        lastError: (text) => `上次执行失败：${text}`,
        unsupported: '仅支持 Windows。',
      },
      en: {
        title: 'Power off when idle',
        subtitle: 'Runs a Windows shutdown once every DSH session goes idle',
        off: 'Not armed',
        armed: 'Armed',
        scheduled: 'Shutdown scheduled',
        offHint: 'Nothing will power the machine off.',
        armedHint: (seconds) => `Shuts down after every session is idle for ${seconds} seconds.`,
        scheduledHint: (seconds) => `Windows is counting down; about ${seconds} seconds left.`,
        mode: 'Mode',
        modeCountdown: 'Countdown',
        modeForce: 'Force',
        modeImmediate: 'Immediate',
        modeHint: 'Countdown can be stalled by an app; force adds /f; immediate has no cancel window.',
        grace: 'Quiet period (s)',
        countdown: 'Countdown (s)',
        dryRun: 'Dry run (log the command, do not shut down)',
        ignoreJobs: 'Ignore background jobs (for example a dev server)',
        jobsBlock: 'Background jobs are still running and will postpone the shutdown; tick the option above to ignore them.',
        arm: 'Arm',
        cancel: 'Cancel',
        busy: 'Working…',
        loading: 'Reading state…',
        unreachable: 'Host state is unreachable; retrying.',
        sessions: (n) => `Sessions running: ${n}`,
        jobs: (n) => `Background jobs running: ${n}`,
        expires: (minutes) => `An unused arming expires after ${minutes} minutes`,
        lastError: (text) => `Last attempt failed: ${text}`,
        unsupported: 'Windows only.',
      },
    }

    function text() {
      const language = typeof navigator === 'object' && navigator !== null && typeof navigator.language === 'string'
        ? navigator.language
        : 'en'
      return language.toLowerCase().startsWith('zh') ? TEXT.zh : TEXT.en
    }

    const CARD = {
      background: 'var(--dsw-alias-bg-layer-1)',
      border: '1px solid var(--dsw-alias-border-l1)',
      borderRadius: 12,
      padding: '16px 18px',
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
      minWidth: 0,
    }
    const ROW = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }
    const LABEL = { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' }
    const VALUE = { fontSize: 13, color: 'var(--dsw-alias-label-primary)' }
    const INPUT = {
      height: 32,
      width: 104,
      padding: '0 10px',
      borderRadius: 8,
      border: '1px solid var(--dsw-alias-border-l2)',
      background: 'var(--dsw-alias-bg-base)',
      color: 'var(--dsw-alias-label-primary)',
      fontSize: 13,
    }
    const BUTTON = {
      height: 34,
      padding: '0 16px',
      borderRadius: 8,
      fontSize: 13,
      fontWeight: 600,
      cursor: 'pointer',
      border: '1px solid transparent',
    }

    /** The sidebar glyph; the sidebar owns the button and the active styling. */
    function PanelIcon(props) {
      const size = typeof props.size === 'number' ? props.size : 20
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          'aria-hidden': 'true',
          style: { display: 'block' },
        },
        h('path', {
          d: 'M12 3.5v7.5',
          stroke: 'currentColor',
          strokeWidth: 1.9,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M7.6 6.4a7.2 7.2 0 1 0 8.8 0',
          stroke: 'currentColor',
          strokeWidth: 1.9,
          strokeLinecap: 'round',
        }),
      )
    }

    function modeLabel(t, mode) {
      if (mode === 'force') return t.modeForce
      if (mode === 'immediate') return t.modeImmediate
      return t.modeCountdown
    }

    function Segmented(props) {
      return h(
        'div',
        {
          style: {
            display: 'inline-flex',
            gap: 3,
            padding: 3,
            borderRadius: 9,
            background: 'var(--dsw-alias-bg-layer-2)',
          },
        },
        props.options.map((option) =>
          h(
            'button',
            {
              key: option.id,
              type: 'button',
              'aria-pressed': props.value === option.id,
              onClick: () => props.onChange(option.id),
              style: {
                height: 28,
                padding: '0 12px',
                borderRadius: 7,
                border: 'none',
                cursor: 'pointer',
                fontSize: 12.5,
                background: props.value === option.id ? 'var(--dsw-alias-bg-overlay)' : 'transparent',
                color: props.value === option.id ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
                boxShadow: props.value === option.id ? '0 1px 3px rgb(0 0 0 / 12%)' : 'none',
              },
            },
            option.label,
          ),
        ),
      )
    }

    function Panel() {
      const t = text()
      const [status, setStatus] = React.useState(null)
      const [draft, setDraft] = React.useState(null)
      const [message, setMessage] = React.useState(null)
      const [busy, setBusy] = React.useState(false)
      const [reachable, setReachable] = React.useState(true)

      React.useEffect(() => {
        let cancelled = false
        const load = async () => {
          try {
            const response = await fetch(API, { headers: { accept: 'application/json' } })
            const payload = await response.json()
            if (cancelled) return
            if (payload.status) {
              setStatus(payload.status)
              setDraft((current) => current ?? {
                mode: payload.status.mode,
                graceSeconds: payload.status.graceSeconds,
                countdownSeconds: payload.status.countdownSeconds,
                dryRun: payload.status.dryRun,
                ignoreJobs: payload.status.ignoreJobs,
              })
            }
            setReachable(true)
          } catch {
            if (!cancelled) setReachable(false)
          }
        }
        load()
        const timer = setInterval(load, POLL_MS)
        return () => {
          cancelled = true
          clearInterval(timer)
        }
      }, [])

      const send = async (body) => {
        setBusy(true)
        try {
          const response = await fetch(API, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          })
          const payload = await response.json()
          if (payload.status) setStatus(payload.status)
          setMessage({
            kind: payload.ok ? 'ok' : 'error',
            text: payload.message ?? payload.error ?? '',
          })
          setReachable(true)
        } catch (error) {
          setMessage({ kind: 'error', text: String(error?.message ?? error) })
          setReachable(false)
        } finally {
          setBusy(false)
        }
      }

      const mode = draft?.mode ?? status?.mode ?? 'countdown'
      const grace = draft?.graceSeconds ?? status?.graceSeconds ?? 90
      const countdown = draft?.countdownSeconds ?? status?.countdownSeconds ?? 60
      const dryRun = draft?.dryRun ?? status?.dryRun ?? false
      const ignoreJobs = draft?.ignoreJobs ?? status?.ignoreJobs ?? false
      const scheduled = status?.scheduled === true
      const armed = status?.armed === true
      const stateColor = scheduled
        ? 'var(--dsw-alias-state-warn-primary)'
        : armed
          ? 'var(--dsw-alias-state-success-primary)'
          : 'var(--dsw-alias-state-idle-primary)'
      const stateLabel = scheduled ? t.scheduled : armed ? t.armed : t.off
      const countdownLeft = scheduled && status?.scheduledAt
        ? Math.max(0, Math.round((status.scheduledAt + countdown * 1000 - Date.now()) / 1000))
        : countdown

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            padding: '28px 32px 40px',
            maxWidth: 760,
            margin: '0 auto',
            width: '100%',
            boxSizing: 'border-box',
            color: 'var(--dsw-alias-label-primary)',
          },
        },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
          h('h1', { style: { margin: 0, fontSize: 20, fontWeight: 650, letterSpacing: 0.1 } }, t.title),
          h('p', { style: { margin: 0, fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } }, t.subtitle),
        ),

        h(
          'div',
          { style: CARD },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10 } },
            h('span', {
              style: {
                width: 8,
                height: 8,
                borderRadius: 999,
                background: stateColor,
                display: 'inline-block',
              },
            }),
            h('strong', { style: { fontSize: 15 } }, status === null ? t.loading : stateLabel),
            status?.dryRun ? h('span', { style: { ...LABEL } }, 'dry run') : null,
          ),
          h(
            'p',
            { style: { margin: 0, fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } },
            status === null
              ? ''
              : scheduled
                ? t.scheduledHint(countdownLeft)
                : armed
                  ? t.armedHint(grace)
                  : t.offHint,
          ),
          h(
            'div',
            { style: { display: 'flex', flexWrap: 'wrap', gap: 18, marginTop: 2 } },
            h('span', { style: LABEL }, t.sessions(status?.runningSessions ?? 0)),
            h('span', { style: LABEL }, t.jobs(status?.runningJobs ?? 0)),
            h('span', { style: LABEL }, t.expires(status?.expiresMinutes ?? 720)),
          ),
          status?.lastError
            ? h('p', { style: { margin: 0, fontSize: 12.5, color: 'var(--dsw-alias-state-error-primary)' } }, t.lastError(status.lastError))
            : null,
          reachable ? null : h('p', { style: { margin: 0, fontSize: 12.5, color: 'var(--dsw-alias-state-warn-primary)' } }, t.unreachable),
        ),

        h(
          'div',
          { style: CARD },
          h('div', { style: ROW }, h('span', { style: VALUE }, t.mode), h(Segmented, {
            value: mode,
            onChange: (next) => setDraft((current) => ({ ...(current ?? {}), mode: next })),
            options: [
              { id: 'countdown', label: t.modeCountdown },
              { id: 'force', label: t.modeForce },
              { id: 'immediate', label: t.modeImmediate },
            ],
          })),
          h('div', { style: ROW },
            h('span', { style: VALUE }, t.grace),
            h('input', {
              type: 'number',
              min: 5,
              max: 86400,
              step: 5,
              value: grace,
              onChange: (event) => setDraft((current) => ({ ...(current ?? {}), graceSeconds: Number(event.target.value) })),
              style: INPUT,
            }),
          ),
          h('div', { style: ROW },
            h('span', { style: VALUE }, t.countdown),
            h('input', {
              type: 'number',
              min: 0,
              max: 3600,
              step: 10,
              value: countdown,
              onChange: (event) => setDraft((current) => ({ ...(current ?? {}), countdownSeconds: Number(event.target.value) })),
              style: INPUT,
            }),
          ),
          h('p', { style: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-label-secondary)' } }, t.modeHint),
          h(
            'label',
            { style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' } },
            h('input', {
              type: 'checkbox',
              checked: dryRun,
              onChange: (event) => setDraft((current) => ({ ...(current ?? {}), dryRun: event.target.checked })),
            }),
            h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, t.dryRun),
          ),
          h(
            'label',
            { style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: 'pointer' } },
            h('input', {
              type: 'checkbox',
              checked: ignoreJobs,
              onChange: (event) => setDraft((current) => ({ ...(current ?? {}), ignoreJobs: event.target.checked })),
            }),
            h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, t.ignoreJobs),
          ),
          !ignoreJobs && (status?.runningJobs ?? 0) > 0
            ? h('p', { style: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-state-warn-primary)' } }, t.jobsBlock)
            : null,
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10, marginTop: 2 } },
            h('button', {
              type: 'button',
              disabled: busy,
              onClick: () => send({ action: 'arm', mode, graceSeconds: grace, countdownSeconds: countdown, dryRun, ignoreJobs }),
              style: {
                ...BUTTON,
                background: 'var(--dsw-alias-brand-primary)',
                color: '#fff',
                opacity: busy ? 0.6 : 1,
                cursor: busy ? 'default' : 'pointer',
              },
            }, busy ? t.busy : t.arm),
            h('button', {
              type: 'button',
              disabled: busy,
              onClick: () => send({ action: 'cancel' }),
              style: {
                ...BUTTON,
                fontWeight: 500,
                background: 'transparent',
                color: 'var(--dsw-alias-label-primary)',
                border: '1px solid var(--dsw-alias-border-l2)',
                opacity: busy ? 0.6 : 1,
              },
            }, t.cancel),
          ),
          message && message.text !== ''
            ? h('p', {
              style: {
                margin: 0,
                fontSize: 12.5,
                color: message.kind === 'ok' ? 'var(--dsw-alias-state-success-primary)' : 'var(--dsw-alias-state-error-primary)',
              },
            }, message.text)
            : null,
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 30,
          label: () => text().title,
        }, PanelIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, Panel))
      },
    }
  },
})
