/**
 * Client half of dsh-poweroff-when-idle.
 *
 * Registers a sidebar panel icon and the main panel it selects. The panel is a
 * thin form over the Host's same-origin JSON API, so the sidebar, the slash
 * commands, and the agent tools all drive one arming state machine. Visible text
 * comes from the Host locale service, so the panel follows the DSH language.
 */
window.__ModuleLoader__.load({
  id: 'dsh-poweroff-when-idle',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'poweroffWhenIdle'
    const API = '/poweroff-when-idle/api'
    const PANEL_ID = 'poweroff-when-idle'
    const POLL_MS = 2000

    const DICT = {
      zh: {
        'app.title': '自动关机',
        'app.subtitle': '所有会话空闲后自动关机，也可以按指定时间关机',
        'state.off': '未开启',
        'state.armed': '已开启',
        'state.scheduled': '已排定',
        'state.offHint': '不会有任何自动关机。',
        'state.idleHint': '所有会话空闲 {grace} 秒后关机。',
        'state.clockHint': '将于 {time} 关机。',
        'state.dry': '演练模式，不会真的关机',
        'state.sessions': '运行中会话 {n}',
        'state.jobs': '后台任务 {n}',
        'state.expires': '空闲触发开启后 {n} 分钟未触发会自动失效',
        'state.lastError': '上次执行失败：{text}',
        'state.unreachable': '读不到宿主状态，稍后重试。',
        'state.cancel': '关闭',
        'state.cancelling': '处理中…',
        'tab.countdown': '倒计时',
        'tab.force': '强制',
        'tab.immediate': '立即',
        'tab.clock': '定时',
        'countdown.summary': '等所有会话空闲下来，再走一段 Windows 倒计时。',
        'countdown.g1': '触发条件：所有 DSH 会话停止工作，并连续静默 N 秒。',
        'countdown.g2': '之后 Windows 开始倒计时，倒计时期间点「关闭」或运行 shutdown /a 都能撤销。',
        'countdown.g3': '有程序挡着时，Windows 会把提示留在屏幕上，不会强行关掉它——适合还有未保存文档的场景。',
        'countdown.g4': '适合：挂着任务跑，跑完自己断电。',
        'countdown.grace': '静默等待（秒）',
        'countdown.countdown': '倒计时（秒）',
        'countdown.action': '开启',
        'force.summary': '触发条件与倒计时相同，但会强制关闭挡路的程序。',
        'force.g1': '和「倒计时」用同一个静默判定，区别是执行时带 /f。',
        'force.g2': '其他程序里未保存的内容会直接丢失，包括浏览器表单和编辑器草稿。',
        'force.g3': '适合：确定没有需要保存的工作，或者机器经常被某个程序卡住关不了机。',
        'force.g4': '撤销方式和倒计时一样。',
        'force.action': '开启（强制）',
        'immediate.summary': '所有会话空闲后立刻关机，没有倒计时。',
        'immediate.g1': '静默期一结束就执行 shutdown /t 0。',
        'immediate.g2': '没有取消窗口：命令发出后机器马上断电。',
        'immediate.g3': '适合：所有工作都已保存，只想在任务结束后立刻关机。',
        'immediate.g4': '不建议和「忽略后台任务」一起用。',
        'immediate.action': '立即开启',
        'clock.summary': '在指定时间关机，不看会话是否空闲。',
        'clock.g1': '到点直接关机，即使那时还有会话在跑，也不会推迟。',
        'clock.g2': '剩余时间交给 Windows，DSH 退出不影响；机器休眠或断电则可能失效。',
        'clock.g3': '只接受未来的时间；今天已经过了这个点就按明天算。',
        'clock.g4': '取消：点「关闭」，或运行 shutdown /a。',
        'clock.time': '关机时间',
        'clock.target': '将于 {time} 执行',
        'clock.invalid': '请填写时间',
        'clock.action': '开启定时',
        'common.dry': '演练模式：只记录命令，不真的关机',
        'common.ignoreJobs': '忽略后台任务（例如 dev server）',
        'common.jobsHint': '后台任务仍在运行，会推迟关机；需要忽略就勾选上一项。',
      },
      en: {
        'app.title': 'Auto shutdown',
        'app.subtitle': 'Shuts down when every session is idle, or at a time you pick',
        'state.off': 'Not enabled',
        'state.armed': 'Enabled',
        'state.scheduled': 'Scheduled',
        'state.offHint': 'Nothing will power the machine off.',
        'state.idleHint': 'Shuts down after every session stays idle for {grace} s.',
        'state.clockHint': 'Shuts down at {time}.',
        'state.dry': 'Dry run — the machine stays on',
        'state.sessions': 'Sessions running: {n}',
        'state.jobs': 'Background jobs: {n}',
        'state.expires': 'An idle arming expires after {n} min without firing',
        'state.lastError': 'Last attempt failed: {text}',
        'state.unreachable': 'Host state is unreachable; retrying.',
        'state.cancel': 'Turn off',
        'state.cancelling': 'Working…',
        'tab.countdown': 'Countdown',
        'tab.force': 'Force',
        'tab.immediate': 'Immediate',
        'tab.clock': 'Schedule',
        'countdown.summary': 'Waits for every session to go idle, then runs a Windows countdown.',
        'countdown.g1': 'Trigger: every DSH session stops working and stays quiet for N seconds.',
        'countdown.g2': 'Windows then counts down; Turn off or shutdown /a cancels it during the countdown.',
        'countdown.g3': 'A blocking app keeps the prompt on screen instead of being closed — good when documents are unsaved.',
        'countdown.g4': 'Best for: leaving a long job to finish and powering off by itself.',
        'countdown.grace': 'Quiet period (s)',
        'countdown.countdown': 'Countdown (s)',
        'countdown.action': 'Turn on',
        'force.summary': 'Same trigger as Countdown, but closes blocking programs with /f.',
        'force.g1': 'Uses the same idle check; the only difference is the /f flag.',
        'force.g2': 'Unsaved work in other programs is lost, including browser forms and editor drafts.',
        'force.g3': 'Best for: nothing needs saving, or one program keeps blocking shutdown.',
        'force.g4': 'Cancel the same way as Countdown.',
        'force.action': 'Turn on (force)',
        'immediate.summary': 'Shuts down as soon as every session is idle, with no countdown.',
        'immediate.g1': 'Runs shutdown /t 0 the moment the quiet period ends.',
        'immediate.g2': 'No cancel window: the machine powers off right after the command.',
        'immediate.g3': 'Best for: everything is saved and you want it off immediately.',
        'immediate.g4': 'Avoid combining it with ignoring background jobs.',
        'immediate.action': 'Turn on now',
        'clock.summary': 'Shuts down at a set time, regardless of session activity.',
        'clock.g1': 'Fires exactly then, even if sessions are still running.',
        'clock.g2': 'Windows owns the timer, so DSH exiting does not matter; sleep or power loss can still drop it.',
        'clock.g3': 'Only future times are accepted; a time already past today means tomorrow.',
        'clock.g4': 'Cancel with Turn off, or shutdown /a.',
        'clock.time': 'Shutdown time',
        'clock.target': 'Runs at {time}',
        'clock.invalid': 'Enter a time',
        'clock.action': 'Schedule it',
        'common.dry': 'Dry run: log the command, do not shut down',
        'common.ignoreJobs': 'Ignore background jobs (for example a dev server)',
        'common.jobsHint': 'Background jobs are running and will postpone the shutdown; tick the option above to ignore them.',
      },
    }

    let locale = null

    function fill(text, params) {
      if (params === undefined) return text
      return text.replace(/\{(\w+)\}/gu, (match, key) => (Object.hasOwn(params, key) ? String(params[key]) : match))
    }

    function subscribeLocale(callback) {
      return locale === null ? () => {} : locale.subscribe(callback)
    }

    function localeRevision() {
      return locale === null ? 0 : locale.getSnapshot().revision
    }

    function useTranslate() {
      React.useSyncExternalStore(subscribeLocale, localeRevision, () => 0)
      const translate = locale === null ? null : locale.bind(NS)
      return React.useCallback(
        (key, params) => fill(translate === null ? key : translate(key), params),
        [translate],
      )
    }

    function languageTag() {
      const active = locale === null ? 'en' : locale.getSnapshot().active
      return typeof active === 'string' && active.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en-GB'
    }

    function formatInstant(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return new Date(value).toLocaleString(languageTag(), {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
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
    const INPUT = {
      height: 32,
      width: 120,
      padding: '0 10px',
      borderRadius: 8,
      border: '1px solid var(--dsw-alias-border-l2)',
      background: 'var(--dsw-alias-bg-base)',
      color: 'var(--dsw-alias-label-primary)',
      fontSize: 13,
      fontFamily: 'inherit',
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
    const GUIDE = {
      margin: 0,
      paddingLeft: 18,
      display: 'flex',
      flexDirection: 'column',
      gap: 6,
      fontSize: 12.5,
      lineHeight: 1.55,
      color: 'var(--dsw-alias-label-secondary)',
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
        h('path', { d: 'M12 3.5v7.5', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' }),
        h('path', {
          d: 'M7.6 6.4a7.2 7.2 0 1 0 8.8 0',
          stroke: 'currentColor',
          strokeWidth: 1.9,
          strokeLinecap: 'round',
        }),
        h('path', { d: 'M12 12.4 15 9.4', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' }),
      )
    }

    function Tabs(props) {
      return h(
        'div',
        {
          role: 'tablist',
          style: {
            display: 'flex',
            gap: 4,
            padding: 4,
            borderRadius: 10,
            background: 'var(--dsw-alias-bg-layer-2)',
            alignSelf: 'flex-start',
          },
        },
        props.items.map((item) =>
          h(
            'button',
            {
              key: item.id,
              type: 'button',
              role: 'tab',
              'aria-selected': props.value === item.id,
              onClick: () => props.onChange(item.id),
              style: {
                height: 30,
                padding: '0 14px',
                borderRadius: 8,
                border: 'none',
                cursor: 'pointer',
                fontSize: 13,
                fontWeight: props.value === item.id ? 600 : 500,
                background: props.value === item.id ? 'var(--dsw-alias-bg-overlay)' : 'transparent',
                color: props.value === item.id ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
                boxShadow: props.value === item.id ? '0 1px 3px rgb(0 0 0 / 12%)' : 'none',
              },
            },
            item.label,
          ),
        ),
      )
    }

    function NumberField(props) {
      return h(
        'label',
        { style: ROW },
        h('span', { style: { fontSize: 13, color: 'var(--dsw-alias-label-primary)' } }, props.label),
        h('input', {
          type: 'number',
          min: props.min,
          max: props.max,
          step: props.step ?? 1,
          value: props.value,
          disabled: props.disabled,
          onChange: (event) => props.onChange(Number(event.target.value)),
          style: { ...INPUT, width: 104, opacity: props.disabled ? 0.6 : 1 },
        }),
      )
    }

    function Check(props) {
      return h(
        'label',
        { style: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, cursor: props.disabled ? 'default' : 'pointer' } },
        h('input', {
          type: 'checkbox',
          checked: props.checked,
          disabled: props.disabled,
          onChange: (event) => props.onChange(event.target.checked),
        }),
        h('span', { style: { color: 'var(--dsw-alias-label-secondary)' } }, props.label),
      )
    }

    function Guide(props) {
      return h(
        'ul',
        { style: GUIDE },
        props.items.map((item, index) => h('li', { key: index }, item)),
      )
    }

    /** Local wall-clock target for a `HH:MM` input: today, or tomorrow if past. */
    function clockTarget(value) {
      const match = /^(\d{2}):(\d{2})$/u.exec(value)
      if (match === null) return null
      const target = new Date()
      target.setHours(Number(match[1]), Number(match[2]), 0, 0)
      let at = target.getTime()
      if (at <= Date.now()) at += 24 * 60 * 60 * 1000
      return at
    }

    function defaultClockValue() {
      const next = new Date(Date.now() + 60 * 60 * 1000)
      next.setMinutes(0, 0, 0)
      return `${String(next.getHours()).padStart(2, '0')}:00`
    }

    function TabBody(props) {
      const t = props.t
      const tab = props.tab
      const draft = props.draft
      const setDraft = props.setDraft
      const busy = props.busy
      const onArm = props.onArm

      const patch = (values) => setDraft((current) => ({ ...(current ?? {}), ...values }))
      const disabled = busy

      const button = (label, onClick) =>
        h('button', {
          type: 'button',
          disabled,
          onClick,
          style: {
            ...BUTTON,
            marginTop: 2,
            background: 'var(--dsw-alias-brand-primary)',
            color: '#fff',
            opacity: disabled ? 0.6 : 1,
            cursor: disabled ? 'default' : 'pointer',
            alignSelf: 'flex-start',
          },
        }, label)

      if (tab === 'clock') {
        const value = typeof draft.clockTime === 'string' && draft.clockTime !== '' ? draft.clockTime : defaultClockValue()
        const at = clockTarget(value)
        return h(
          'div',
          { style: { ...CARD, gap: 14 } },
          h('h2', { style: { margin: 0, fontSize: 15, fontWeight: 650 } }, t('tab.clock')),
          h('p', { style: { margin: 0, fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } }, t('clock.summary')),
          h(Guide, { items: [t('clock.g1'), t('clock.g2'), t('clock.g3'), t('clock.g4')] }),
          h(
            'label',
            { style: ROW },
            h('span', { style: { fontSize: 13 } }, t('clock.time')),
            h('input', {
              type: 'time',
              value,
              onChange: (event) => patch({ clockTime: event.target.value }),
              style: { ...INPUT, width: 132 },
            }),
          ),
          h('p', { style: { margin: 0, ...LABEL } }, at === null ? t('clock.invalid') : t('clock.target', { time: formatInstant(at) })),
          button(t('clock.action'), () => onArm({ kind: 'clock', at })),
        )
      }

      const isIdleTab = tab === 'countdown' || tab === 'force'
      const guideKey = `${tab}.g`
      const items = [1, 2, 3, 4].map((index) => t(`${guideKey}${index}`))
      const actionLabel = t(`${tab}.action`)

      const arm = () =>
        onArm({
          kind: 'idle',
          mode: tab,
          graceSeconds: draft.graceSeconds,
          countdownSeconds: draft.countdownSeconds,
        })

      return h(
        'div',
        { style: { ...CARD, gap: 14 } },
        h('h2', { style: { margin: 0, fontSize: 15, fontWeight: 650 } }, t(`tab.${tab}`)),
        h('p', { style: { margin: 0, fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } }, t(`${tab}.summary`)),
        h(Guide, { items }),
        isIdleTab
          ? h(NumberField, {
            label: t('countdown.grace'),
            min: 5,
            max: 86400,
            step: 5,
            value: draft.graceSeconds,
            disabled,
            onChange: (value) => patch({ graceSeconds: value }),
          })
          : null,
        isIdleTab
          ? h(NumberField, {
            label: t('countdown.countdown'),
            min: 0,
            max: 3600,
            step: 10,
            value: draft.countdownSeconds,
            disabled,
            onChange: (value) => patch({ countdownSeconds: value }),
          })
          : null,
        button(actionLabel, arm),
      )
    }

    function Panel() {
      const t = useTranslate()
      const [status, setStatus] = React.useState(null)
      const [draft, setDraft] = React.useState(null)
      const [tab, setTab] = React.useState('countdown')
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
          setMessage({ kind: payload.ok ? 'ok' : 'error', text: payload.message ?? payload.error ?? '' })
          setReachable(true)
        } catch (error) {
          setMessage({ kind: 'error', text: String(error?.message ?? error) })
          setReachable(false)
        } finally {
          setBusy(false)
        }
      }

      const arm = (request) => {
        const common = {
          action: 'arm',
          dryRun: draft?.dryRun === true,
          ignoreJobs: draft?.ignoreJobs === true,
          mode: request.mode,
          graceSeconds: draft?.graceSeconds,
          countdownSeconds: draft?.countdownSeconds,
          kind: request.kind,
          at: request.at,
        }
        send(common)
      }

      const scheduled = status?.scheduled === true
      const armed = status?.armed === true
      const isClock = status?.kind === 'clock'
      const stateColor = scheduled
        ? 'var(--dsw-alias-state-warn-primary)'
        : armed
          ? 'var(--dsw-alias-state-success-primary)'
          : 'var(--dsw-alias-state-idle-primary)'
      const stateLabel = scheduled ? t('state.scheduled') : armed ? t('state.armed') : t('state.off')
      const stateHint = !armed
        ? t('state.offHint')
        : isClock
          ? t('state.clockHint', { time: formatInstant(status?.scheduledFor) })
          : t('state.idleHint', { grace: status?.graceSeconds ?? draft?.graceSeconds ?? 90 })

      const resolvedDraft = draft ?? { graceSeconds: 90, countdownSeconds: 60, dryRun: false, ignoreJobs: false }

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            padding: '28px 32px 40px',
            maxWidth: 780,
            margin: '0 auto',
            width: '100%',
            boxSizing: 'border-box',
            color: 'var(--dsw-alias-label-primary)',
          },
        },
        h(
          'div',
          { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
          h('h1', { style: { margin: 0, fontSize: 20, fontWeight: 650, letterSpacing: 0.1 } }, t('app.title')),
          h('p', { style: { margin: 0, fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } }, t('app.subtitle')),
        ),

        h(
          'div',
          { style: CARD },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
            h('span', { style: { width: 8, height: 8, borderRadius: 999, background: stateColor, display: 'inline-block' } }),
            h('strong', { style: { fontSize: 15 } }, status === null ? '…' : stateLabel),
            status?.dryRun ? h('span', { style: LABEL }, t('state.dry')) : null,
            h('span', { style: { flex: '1 1 auto' } }),
            armed
              ? h('button', {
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
              }, busy ? t('state.cancelling') : t('state.cancel'))
              : null,
          ),
          h('p', { style: { margin: 0, fontSize: 13, color: 'var(--dsw-alias-label-secondary)' } }, stateHint),
          h(
            'div',
            { style: { display: 'flex', flexWrap: 'wrap', gap: 18 } },
            h('span', { style: LABEL }, t('state.sessions', { n: status?.runningSessions ?? 0 })),
            h('span', { style: LABEL }, t('state.jobs', { n: status?.runningJobs ?? 0 })),
            armed && !isClock ? h('span', { style: LABEL }, t('state.expires', { n: status?.expiresMinutes ?? 720 })) : null,
          ),
          status?.lastError
            ? h('p', { style: { margin: 0, fontSize: 12.5, color: 'var(--dsw-alias-state-error-primary)' } }, t('state.lastError', { text: status.lastError }))
            : null,
          reachable ? null : h('p', { style: { margin: 0, fontSize: 12.5, color: 'var(--dsw-alias-state-warn-primary)' } }, t('state.unreachable')),
        ),

        h(Tabs, {
          value: tab,
          onChange: setTab,
          items: [
            { id: 'countdown', label: t('tab.countdown') },
            { id: 'force', label: t('tab.force') },
            { id: 'immediate', label: t('tab.immediate') },
            { id: 'clock', label: t('tab.clock') },
          ],
        }),

        h(TabBody, { t, tab, draft: resolvedDraft, setDraft, busy, onArm: arm }),

        h(
          'div',
          { style: { ...CARD, gap: 10 } },
          h(Check, {
            checked: resolvedDraft.dryRun === true,
            onChange: (checked) => setDraft((current) => ({ ...(current ?? {}), dryRun: checked })),
            label: t('common.dry'),
          }),
          tab === 'clock'
            ? null
            : h(Check, {
              checked: resolvedDraft.ignoreJobs === true,
              onChange: (checked) => setDraft((current) => ({ ...(current ?? {}), ignoreJobs: checked })),
              label: t('common.ignoreJobs'),
            }),
          tab === 'clock' || resolvedDraft.ignoreJobs === true || (status?.runningJobs ?? 0) === 0
            ? null
            : h('p', { style: { margin: 0, fontSize: 12, color: 'var(--dsw-alias-state-warn-primary)' } }, t('common.jobsHint')),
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
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const service = ctx.get('locale')
        const disposers = []
        if (service !== undefined) {
          locale = service
          for (const language of ['zh', 'en']) {
            disposers.push(service.register(NS, language, DICT[language]))
          }
        }
        ctx.effect(() => () => {
          for (const dispose of disposers) dispose()
          locale = null
        })

        const label = () => {
          const translate = locale === null ? null : locale.bind(NS)
          const title = translate === null ? '' : translate('app.title')
          return title === '' || title === 'app.title' ? '自动关机' : title
        }

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 30,
          label,
          locale: NS,
        }, PanelIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, Panel))
      },
    }
  },
})
