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
      "zh": {
        "app.title": "自动关机",
        "app.subtitle": "所有会话空闲后自动关机，也可以按指定时间关机",
        "state.off": "未开启",
        "state.armed": "已开启",
        "state.scheduled": "已排定",
        "state.offHint": "不会有任何自动关机。",
        "state.idleHint": "所有会话空闲 {grace} 秒后关机。",
        "state.clockHint": "将于 {time} 关机。",
        "state.dry": "演练模式，不会真的关机",
        "state.sessions": "运行中会话 {n}",
        "state.jobs": "后台任务 {n}",
        "state.expires": "空闲触发开启后 {n} 分钟未触发会自动失效",
        "state.lastError": "上次执行失败：{text}",
        "state.unreachable": "读不到宿主状态，稍后重试。",
        "state.cancel": "关闭",
        "state.cancelling": "处理中…",
        "tab.countdown": "倒计时",
        "tab.force": "强制",
        "tab.immediate": "立即",
        "tab.clock": "定时",
        "countdown.summary": "等所有会话空闲下来，再走一段 Windows 倒计时。",
        "countdown.g1": "触发条件：所有 DSH 会话停止工作，并连续静默 N 秒。",
        "countdown.g2": "之后 Windows 开始倒计时，倒计时期间点「关闭」或运行 shutdown /a 都能撤销。",
        "countdown.g3": "有程序挡着时，Windows 会把提示留在屏幕上，不会强行关掉它——适合还有未保存文档的场景。",
        "countdown.g4": "适合：挂着任务跑，跑完自己断电。",
        "countdown.grace": "静默等待（秒）",
        "countdown.countdown": "倒计时（秒）",
        "countdown.action": "开启",
        "force.summary": "触发条件与倒计时相同，但会强制关闭挡路的程序。",
        "force.g1": "和「倒计时」用同一个静默判定，区别是执行时带 /f。",
        "force.g2": "其他程序里未保存的内容会直接丢失，包括浏览器表单和编辑器草稿。",
        "force.g3": "适合：确定没有需要保存的工作，或者机器经常被某个程序卡住关不了机。",
        "force.g4": "撤销方式和倒计时一样。",
        "force.action": "开启（强制）",
        "immediate.summary": "所有会话空闲后立刻关机，没有倒计时。",
        "immediate.g1": "静默期一结束就执行 shutdown /t 0。",
        "immediate.g2": "没有取消窗口：命令发出后机器马上断电。",
        "immediate.g3": "适合：所有工作都已保存，只想在任务结束后立刻关机。",
        "immediate.g4": "不建议和「忽略后台任务」一起用。",
        "immediate.action": "立即开启",
        "clock.summary": "在指定时间关机，不看会话是否空闲。",
        "clock.g1": "到点直接关机，即使那时还有会话在跑，也不会推迟。",
        "clock.g2": "剩余时间交给 Windows，DSH 退出不影响；机器休眠或断电则可能失效。",
        "clock.g3": "只接受未来的时间；今天已经过了这个点就按明天算。",
        "clock.g4": "取消：点「关闭」，或运行 shutdown /a。",
        "clock.time": "关机时间",
        "clock.target": "将于 {time} 执行",
        "clock.invalid": "请填写时间",
        "clock.action": "开启定时",
        "common.dry": "演练模式：只记录命令，不真的关机",
        "common.ignoreJobs": "忽略后台任务（例如 dev server）",
        "common.jobsHint": "后台任务仍在运行，会推迟关机；需要忽略就勾选上一项。",
        "remote.title": "远程连接",
        "remote.hint": "桌面端不显示官方的远程连接页，这里直接取登录链接。链接等同于凭据，进程重启前一直有效，用完建议重启 DSH 使其失效。",
        "remote.fetch": "获取登录链接",
        "remote.copy": "复制",
        "remote.copied": "已复制",
        "remote.error": "获取失败：{text}"
      },
      "en": {
        "app.title": "Auto shutdown",
        "app.subtitle": "Shuts down when every session is idle, or at a time you pick",
        "state.off": "Not enabled",
        "state.armed": "Enabled",
        "state.scheduled": "Scheduled",
        "state.offHint": "Nothing will power the machine off.",
        "state.idleHint": "Shuts down after every session stays idle for {grace} s.",
        "state.clockHint": "Shuts down at {time}.",
        "state.dry": "Dry run — the machine stays on",
        "state.sessions": "Sessions running: {n}",
        "state.jobs": "Background jobs: {n}",
        "state.expires": "An idle arming expires after {n} min without firing",
        "state.lastError": "Last attempt failed: {text}",
        "state.unreachable": "Host state is unreachable; retrying.",
        "state.cancel": "Turn off",
        "state.cancelling": "Working…",
        "tab.countdown": "Countdown",
        "tab.force": "Force",
        "tab.immediate": "Immediate",
        "tab.clock": "Schedule",
        "countdown.summary": "Waits for every session to go idle, then runs a Windows countdown.",
        "countdown.g1": "Trigger: every DSH session stops working and stays quiet for N seconds.",
        "countdown.g2": "Windows then counts down; Turn off or shutdown /a cancels it during the countdown.",
        "countdown.g3": "A blocking app keeps the prompt on screen instead of being closed — good when documents are unsaved.",
        "countdown.g4": "Best for: leaving a long job to finish and powering off by itself.",
        "countdown.grace": "Quiet period (s)",
        "countdown.countdown": "Countdown (s)",
        "countdown.action": "Turn on",
        "force.summary": "Same trigger as Countdown, but closes blocking programs with /f.",
        "force.g1": "Uses the same idle check; the only difference is the /f flag.",
        "force.g2": "Unsaved work in other programs is lost, including browser forms and editor drafts.",
        "force.g3": "Best for: nothing needs saving, or one program keeps blocking shutdown.",
        "force.g4": "Cancel the same way as Countdown.",
        "force.action": "Turn on (force)",
        "immediate.summary": "Shuts down as soon as every session is idle, with no countdown.",
        "immediate.g1": "Runs shutdown /t 0 the moment the quiet period ends.",
        "immediate.g2": "No cancel window: the machine powers off right after the command.",
        "immediate.g3": "Best for: everything is saved and you want it off immediately.",
        "immediate.g4": "Avoid combining it with ignoring background jobs.",
        "immediate.action": "Turn on now",
        "clock.summary": "Shuts down at a set time, regardless of session activity.",
        "clock.g1": "Fires exactly then, even if sessions are still running.",
        "clock.g2": "Windows owns the timer, so DSH exiting does not matter; sleep or power loss can still drop it.",
        "clock.g3": "Only future times are accepted; a time already past today means tomorrow.",
        "clock.g4": "Cancel with Turn off, or shutdown /a.",
        "clock.time": "Shutdown time",
        "clock.target": "Runs at {time}",
        "clock.invalid": "Enter a time",
        "clock.action": "Schedule it",
        "common.dry": "Dry run: log the command, do not shut down",
        "common.ignoreJobs": "Ignore background jobs (for example a dev server)",
        "common.jobsHint": "Background jobs are running and will postpone the shutdown; tick the option above to ignore them.",
        "remote.title": "Remote connection",
        "remote.hint": "The desktop build hides the official page, so this fetches the login link directly. Treat it as a credential: it stays valid until the Host process restarts.",
        "remote.fetch": "Get login link",
        "remote.copy": "Copy",
        "remote.copied": "Copied",
        "remote.error": "Failed: {text}"
      },
      "ja": {
        "app.title": "自動シャットダウン",
        "app.subtitle": "すべてのセッションがアイドルになったとき、または指定した時刻にシャットダウンします",
        "state.off": "無効",
        "state.armed": "有効",
        "state.scheduled": "予約済み",
        "state.offHint": "電源は切られません。",
        "state.idleHint": "すべてのセッションが {grace} 秒アイドルのままになるとシャットダウンします。",
        "state.clockHint": "{time} にシャットダウンします。",
        "state.dry": "ドライラン — 電源は切られません",
        "state.sessions": "実行中のセッション: {n}",
        "state.jobs": "バックグラウンドジョブ: {n}",
        "state.expires": "アイドル待機は {n} 分たっても実行されないと失効します",
        "state.lastError": "前回の試行に失敗しました: {text}",
        "state.unreachable": "ホストの状態を取得できません。再試行しています。",
        "state.cancel": "オフにする",
        "state.cancelling": "処理中…",
        "tab.countdown": "カウントダウン",
        "tab.force": "強制",
        "tab.immediate": "即時",
        "tab.clock": "スケジュール",
        "countdown.summary": "すべてのセッションがアイドルになるまで待ち、その後 Windows のカウントダウンを開始します。",
        "countdown.g1": "条件: DSH のすべてのセッションが作業を止め、N 秒間静かな状態が続くこと。",
        "countdown.g2": "その後 Windows がカウントダウンを始め、カウントダウン中は「オフにする」または shutdown /a で中止できます。",
        "countdown.g3": "ブロック中のアプリは閉じられず確認ダイアログが画面に残るので、未保存のドキュメントがあるときに適しています。",
        "countdown.g4": "用途: 長時間の処理を終わらせてから自動で電源を切りたいとき。",
        "countdown.grace": "静穏時間（秒）",
        "countdown.countdown": "カウントダウン（秒）",
        "countdown.action": "オンにする",
        "force.summary": "条件はカウントダウンと同じですが、/f でブロック中のプログラムを強制終了します。",
        "force.g1": "アイドル判定は同じで、違うのは /f フラグだけです。",
        "force.g2": "他のプログラムの未保存の作業は失われ、ブラウザのフォームやエディタの下書きも対象です。",
        "force.g3": "用途: 保存が必要なものがなかったり、1 つのプログラムがシャットダウンを妨げ続けたりするとき。",
        "force.g4": "中止の方法はカウントダウンと同じです。",
        "force.action": "オンにする（強制）",
        "immediate.summary": "すべてのセッションがアイドルになったら、カウントダウンなしですぐにシャットダウンします。",
        "immediate.g1": "静穏時間が終わった時点で shutdown /t 0 を実行します。",
        "immediate.g2": "中止できる猶予はなく、コマンドの直後に電源が切れます。",
        "immediate.g3": "用途: すべて保存済みで、すぐに電源を切りたいとき。",
        "immediate.g4": "バックグラウンドジョブを無視する設定との併用は避けてください。",
        "immediate.action": "今すぐオンにする",
        "clock.summary": "セッションの状態に関係なく、指定した時刻にシャットダウンします。",
        "clock.g1": "セッションが動作中でも、指定した時刻に必ず実行されます。",
        "clock.g2": "タイマーは Windows 側が管理するため DSH が終了しても動作しますが、スリープや電源断では失われることがあります。",
        "clock.g3": "受け付けるのは未来の時刻だけで、今日すでに過ぎた時刻は翌日の扱いになります。",
        "clock.g4": "中止するには「オフにする」または shutdown /a を使います。",
        "clock.time": "シャットダウン時刻",
        "clock.target": "{time} に実行",
        "clock.invalid": "時刻を入力してください",
        "clock.action": "予約する",
        "common.dry": "ドライラン: コマンドをログに記録し、シャットダウンはしません",
        "common.ignoreJobs": "バックグラウンドジョブを無視する（例: dev server）",
        "common.jobsHint": "バックグラウンドジョブが実行中で、シャットダウンが延期されます。無視するには上のオプションをオンにしてください。"
      },
      "es": {
        "app.title": "Apagado automático",
        "app.subtitle": "Se apaga cuando todas las sesiones están inactivas o a la hora que elijas",
        "state.off": "No activado",
        "state.armed": "Activado",
        "state.scheduled": "Programado",
        "state.offHint": "No se apagará el equipo.",
        "state.idleHint": "Se apaga cuando todas las sesiones permanecen inactivas {grace} s.",
        "state.clockHint": "Se apaga a las {time}.",
        "state.dry": "Simulación — el equipo no se apaga",
        "state.sessions": "Sesiones activas: {n}",
        "state.jobs": "Tareas en segundo plano: {n}",
        "state.expires": "La activación por inactividad caduca a los {n} min sin ejecutarse",
        "state.lastError": "Error en el último intento: {text}",
        "state.unreachable": "No se puede acceder al estado del equipo; reintentando.",
        "state.cancel": "Desactivar",
        "state.cancelling": "Procesando…",
        "tab.countdown": "Cuenta atrás",
        "tab.force": "Forzar",
        "tab.immediate": "Inmediato",
        "tab.clock": "Programación",
        "countdown.summary": "Espera a que todas las sesiones estén inactivas y luego inicia una cuenta atrás de Windows.",
        "countdown.g1": "Activación: todas las sesiones de DSH dejan de trabajar y se mantienen inactivas N segundos.",
        "countdown.g2": "Después Windows hace la cuenta atrás, que puedes cancelar con Desactivar o shutdown /a.",
        "countdown.g3": "Una aplicación bloqueante deja el aviso en pantalla en lugar de cerrarse, lo que viene bien si hay documentos sin guardar.",
        "countdown.g4": "Ideal para: dejar terminar un trabajo largo y que el equipo se apague solo.",
        "countdown.grace": "Periodo de inactividad (s)",
        "countdown.countdown": "Cuenta atrás (s)",
        "countdown.action": "Activar",
        "force.summary": "Mismo activador que Cuenta atrás, pero cierra los programas bloqueantes con /f.",
        "force.g1": "Usa la misma comprobación de inactividad; la única diferencia es el indicador /f.",
        "force.g2": "Se pierde el trabajo sin guardar de otros programas, incluidos formularios del navegador y borradores del editor.",
        "force.g3": "Ideal para: cuando no hay nada que guardar o un programa impide el apagado.",
        "force.g4": "Se cancela igual que la cuenta atrás.",
        "force.action": "Activar (forzar)",
        "immediate.summary": "Se apaga en cuanto todas las sesiones están inactivas, sin cuenta atrás.",
        "immediate.g1": "Ejecuta shutdown /t 0 en cuanto termina el periodo de inactividad.",
        "immediate.g2": "No hay margen para cancelar: el equipo se apaga justo después del comando.",
        "immediate.g3": "Ideal para: todo está guardado y quieres apagarlo de inmediato.",
        "immediate.g4": "Evita combinarlo con la opción de ignorar tareas en segundo plano.",
        "immediate.action": "Activar ahora",
        "clock.summary": "Se apaga a una hora fija, sin importar la actividad de las sesiones.",
        "clock.g1": "Se ejecuta exactamente a esa hora, aunque las sesiones sigan activas.",
        "clock.g2": "El temporizador lo gestiona Windows, así que da igual que DSH se cierre; la suspensión o un corte de luz pueden anularlo.",
        "clock.g3": "Solo se aceptan horas futuras, y una hora ya pasada hoy se toma como mañana.",
        "clock.g4": "Cancela con Desactivar o shutdown /a.",
        "clock.time": "Hora de apagado",
        "clock.target": "Se ejecuta a las {time}",
        "clock.invalid": "Escribe una hora",
        "clock.action": "Programar",
        "common.dry": "Simulación: registra el comando, no apaga el equipo",
        "common.ignoreJobs": "Ignorar tareas en segundo plano (por ejemplo, un dev server)",
        "common.jobsHint": "Hay tareas en segundo plano en ejecución que retrasarán el apagado; marca la opción de arriba para ignorarlas."
      },
      "fr": {
        "app.title": "Arrêt automatique",
        "app.subtitle": "Éteint le PC quand toutes les sessions sont inactives, ou à l'heure de votre choix",
        "state.off": "Non activé",
        "state.armed": "Activé",
        "state.scheduled": "Programmé",
        "state.offHint": "Rien ne mettra le PC hors tension.",
        "state.idleHint": "Éteint le PC après {grace} s d'inactivité de toutes les sessions.",
        "state.clockHint": "Éteint le PC à {time}.",
        "state.dry": "Simulation — le PC reste allumé",
        "state.sessions": "Sessions en cours : {n}",
        "state.jobs": "Tâches en arrière-plan : {n}",
        "state.expires": "Une activation par inactivité expire après {n} min sans se déclencher",
        "state.lastError": "Échec de la dernière tentative : {text}",
        "state.unreachable": "État de l'hôte inaccessible ; nouvelle tentative en cours.",
        "state.cancel": "Désactiver",
        "state.cancelling": "En cours…",
        "tab.countdown": "Compte à rebours",
        "tab.force": "Forcer",
        "tab.immediate": "Immédiat",
        "tab.clock": "Planification",
        "countdown.summary": "Attend que toutes les sessions soient inactives, puis lance le compte à rebours de Windows.",
        "countdown.g1": "Déclencheur : toutes les sessions DSH arrêtent de travailler et restent calmes N secondes.",
        "countdown.g2": "Windows lance alors le compte à rebours, que Désactiver ou shutdown /a annule pendant le décompte.",
        "countdown.g3": "Une application qui bloque laisse la fenêtre à l'écran au lieu d'être fermée, ce qui est utile si des documents ne sont pas enregistrés.",
        "countdown.g4": "Idéal pour : laisser finir une longue tâche et éteindre le PC tout seul.",
        "countdown.grace": "Période de calme (s)",
        "countdown.countdown": "Compte à rebours (s)",
        "countdown.action": "Activer",
        "force.summary": "Même déclencheur que Compte à rebours, mais ferme les programmes bloquants avec /f.",
        "force.g1": "Même contrôle d'inactivité ; la seule différence est l'option /f.",
        "force.g2": "Le travail non enregistré des autres programmes est perdu, y compris les formulaires du navigateur et les brouillons d'éditeur.",
        "force.g3": "Idéal pour : rien à enregistrer, ou un programme qui bloque l'arrêt.",
        "force.g4": "Annulation identique à Compte à rebours.",
        "force.action": "Activer (forcer)",
        "immediate.summary": "Éteint le PC dès que toutes les sessions sont inactives, sans compte à rebours.",
        "immediate.g1": "Exécute shutdown /t 0 dès la fin de la période de calme.",
        "immediate.g2": "Aucun délai d'annulation : le PC s'éteint juste après la commande.",
        "immediate.g3": "Idéal pour : tout est enregistré et vous voulez éteindre tout de suite.",
        "immediate.g4": "Évitez de le combiner avec l'option d'ignorer les tâches en arrière-plan.",
        "immediate.action": "Activer maintenant",
        "clock.summary": "Éteint le PC à une heure fixe, quelle que soit l'activité des sessions.",
        "clock.g1": "Se déclenche exactement à cette heure, même si des sessions tournent encore.",
        "clock.g2": "C'est Windows qui gère le minuteur, donc la fermeture de DSH n'a pas d'importance ; une mise en veille ou une coupure de courant peut toutefois l'annuler.",
        "clock.g3": "Seules les heures à venir sont acceptées, et une heure déjà passée aujourd'hui est reportée à demain.",
        "clock.g4": "Annulez avec Désactiver ou shutdown /a.",
        "clock.time": "Heure d'arrêt",
        "clock.target": "S'exécute à {time}",
        "clock.invalid": "Saisissez une heure",
        "clock.action": "Programmer",
        "common.dry": "Simulation : journalise la commande, sans éteindre le PC",
        "common.ignoreJobs": "Ignorer les tâches en arrière-plan (par exemple un dev server)",
        "common.jobsHint": "Des tâches en arrière-plan sont en cours et vont retarder l'arrêt ; cochez l'option ci-dessus pour les ignorer."
      },
      "de": {
        "app.title": "Automatisches Herunterfahren",
        "app.subtitle": "Fährt herunter, wenn alle Sitzungen inaktiv sind, oder zu einer gewählten Uhrzeit",
        "state.off": "Nicht aktiviert",
        "state.armed": "Aktiviert",
        "state.scheduled": "Geplant",
        "state.offHint": "Nichts schaltet den Rechner aus.",
        "state.idleHint": "Fährt herunter, wenn alle Sitzungen {grace} s inaktiv sind.",
        "state.clockHint": "Fährt um {time} herunter.",
        "state.dry": "Testlauf — der Rechner bleibt an",
        "state.sessions": "Aktive Sitzungen: {n}",
        "state.jobs": "Hintergrundaufgaben: {n}",
        "state.expires": "Eine Aktivierung per Inaktivität verfällt nach {n} Min ohne Auslösung",
        "state.lastError": "Letzter Versuch fehlgeschlagen: {text}",
        "state.unreachable": "Host-Status nicht erreichbar; neuer Versuch läuft.",
        "state.cancel": "Ausschalten",
        "state.cancelling": "Wird ausgeführt…",
        "tab.countdown": "Countdown",
        "tab.force": "Erzwingen",
        "tab.immediate": "Sofort",
        "tab.clock": "Zeitplan",
        "countdown.summary": "Wartet, bis alle Sitzungen inaktiv sind, und startet dann einen Windows-Countdown.",
        "countdown.g1": "Auslöser: Alle DSH-Sitzungen hören auf zu arbeiten und bleiben N Sekunden ruhig.",
        "countdown.g2": "Dann zählt Windows herunter, und Ausschalten oder shutdown /a bricht den Countdown ab.",
        "countdown.g3": "Ein blockierendes Programm lässt den Hinweis auf dem Bildschirm, statt geschlossen zu werden — gut bei ungespeicherten Dokumenten.",
        "countdown.g4": "Am besten für: einen langen Auftrag fertig laufen lassen und den Rechner danach selbst ausschalten.",
        "countdown.grace": "Ruhezeit (s)",
        "countdown.countdown": "Countdown (s)",
        "countdown.action": "Einschalten",
        "force.summary": "Gleicher Auslöser wie Countdown, schließt aber blockierende Programme mit /f.",
        "force.g1": "Nutzt dieselbe Inaktivitätsprüfung; der einzige Unterschied ist das Flag /f.",
        "force.g2": "Ungespeicherte Arbeit in anderen Programmen geht verloren, auch Browserformulare und Editor-Entwürfe.",
        "force.g3": "Am besten für: nichts muss gespeichert werden, oder ein Programm blockiert das Herunterfahren.",
        "force.g4": "Abbrechen wie bei Countdown.",
        "force.action": "Einschalten (erzwingen)",
        "immediate.summary": "Fährt herunter, sobald alle Sitzungen inaktiv sind, ohne Countdown.",
        "immediate.g1": "Führt shutdown /t 0 aus, sobald die Ruhezeit endet.",
        "immediate.g2": "Kein Zeitfenster zum Abbrechen: Der Rechner schaltet direkt nach dem Befehl ab.",
        "immediate.g3": "Am besten für: alles ist gespeichert und er soll sofort aus sein.",
        "immediate.g4": "Nicht mit der Option zum Ignorieren von Hintergrundaufgaben kombinieren.",
        "immediate.action": "Jetzt einschalten",
        "clock.summary": "Fährt zu einer festen Uhrzeit herunter, unabhängig von der Sitzungsaktivität.",
        "clock.g1": "Löst genau dann aus, auch wenn noch Sitzungen laufen.",
        "clock.g2": "Den Timer verwaltet Windows, daher ist ein Beenden von DSH unerheblich; Ruhezustand oder Stromausfall können ihn aber verwerfen.",
        "clock.g3": "Nur künftige Zeiten werden akzeptiert, und eine heute schon verstrichene Zeit bedeutet morgen.",
        "clock.g4": "Abbrechen mit Ausschalten oder shutdown /a.",
        "clock.time": "Abschaltzeit",
        "clock.target": "Läuft um {time}",
        "clock.invalid": "Zeit eingeben",
        "clock.action": "Planen",
        "common.dry": "Testlauf: Befehl nur protokollieren, nicht herunterfahren",
        "common.ignoreJobs": "Hintergrundaufgaben ignorieren (zum Beispiel einen dev server)",
        "common.jobsHint": "Es laufen Hintergrundaufgaben, die das Herunterfahren verzögern; die Option oben aktivieren, um sie zu ignorieren."
      },
      "ru": {
        "app.title": "Автоматическое выключение",
        "app.subtitle": "Выключает компьютер, когда все сессии неактивны, или в выбранное время",
        "state.off": "Не включено",
        "state.armed": "Включено",
        "state.scheduled": "Запланировано",
        "state.offHint": "Компьютер не будет выключен.",
        "state.idleHint": "Выключает компьютер, когда все сессии неактивны {grace} с.",
        "state.clockHint": "Выключает компьютер в {time}.",
        "state.dry": "Пробный запуск — компьютер остаётся включённым",
        "state.sessions": "Активных сессий: {n}",
        "state.jobs": "Фоновых задач: {n}",
        "state.expires": "Включение по бездействию истекает через {n} мин, если не сработало",
        "state.lastError": "Последняя попытка не удалась: {text}",
        "state.unreachable": "Состояние хоста недоступно; повторяем попытку.",
        "state.cancel": "Выключить",
        "state.cancelling": "Выполняется…",
        "tab.countdown": "Обратный отсчёт",
        "tab.force": "Принудительно",
        "tab.immediate": "Сразу",
        "tab.clock": "Расписание",
        "countdown.summary": "Ждёт, пока все сессии станут неактивными, затем запускает обратный отсчёт Windows.",
        "countdown.g1": "Условие: все сессии DSH перестают работать и остаются тихими N секунд.",
        "countdown.g2": "Затем Windows ведёт обратный отсчёт, который можно отменить кнопкой «Выключить» или командой shutdown /a.",
        "countdown.g3": "Блокирующая программа оставляет запрос на экране, а не закрывается, что удобно при несохранённых документах.",
        "countdown.g4": "Лучше всего: дать долгой задаче завершиться и выключить компьютер автоматически.",
        "countdown.grace": "Период тишины (с)",
        "countdown.countdown": "Обратный отсчёт (с)",
        "countdown.action": "Включить",
        "force.summary": "Тот же триггер, что у обратного отсчёта, но блокирующие программы закрываются с /f.",
        "force.g1": "Та же проверка бездействия; отличие только в ключе /f.",
        "force.g2": "Несохранённая работа в других программах будет потеряна, включая формы в браузере и черновики в редакторах.",
        "force.g3": "Лучше всего: сохранять нечего или одна программа мешает выключению.",
        "force.g4": "Отмена такая же, как у обратного отсчёта.",
        "force.action": "Включить (принудительно)",
        "immediate.summary": "Выключает компьютер сразу после того, как все сессии станут неактивными, без отсчёта.",
        "immediate.g1": "Запускает shutdown /t 0 сразу по окончании периода тишины.",
        "immediate.g2": "Окна для отмены нет: компьютер выключается сразу после команды.",
        "immediate.g3": "Лучше всего: всё сохранено и нужно выключить немедленно.",
        "immediate.g4": "Не стоит совмещать с игнорированием фоновых задач.",
        "immediate.action": "Включить сейчас",
        "clock.summary": "Выключает компьютер в заданное время независимо от активности сессий.",
        "clock.g1": "Срабатывает ровно в это время, даже если сессии ещё работают.",
        "clock.g2": "Таймером управляет Windows, поэтому выход из DSH не важен, но сон или пропадание питания могут его сбросить.",
        "clock.g3": "Принимается только будущее время, а уже прошедшее сегодня время означает завтра.",
        "clock.g4": "Отменить можно кнопкой «Выключить» или командой shutdown /a.",
        "clock.time": "Время выключения",
        "clock.target": "Сработает в {time}",
        "clock.invalid": "Введите время",
        "clock.action": "Запланировать",
        "common.dry": "Пробный запуск: записать команду в журнал, не выключать",
        "common.ignoreJobs": "Игнорировать фоновые задачи (например, dev server)",
        "common.jobsHint": "Фоновые задачи выполняются и отложат выключение; отметьте пункт выше, чтобы их игнорировать."
      },
      "pt": {
        "app.title": "Desligamento automático",
        "app.subtitle": "Desliga quando todas as sessões estiverem ociosas, ou no horário escolhido",
        "state.off": "Não ativado",
        "state.armed": "Ativado",
        "state.scheduled": "Agendado",
        "state.offHint": "Nada vai desligar o computador.",
        "state.idleHint": "Desliga quando todas as sessões ficam ociosas por {grace} s.",
        "state.clockHint": "Desliga às {time}.",
        "state.dry": "Simulação — o computador continua ligado",
        "state.sessions": "Sessões em execução: {n}",
        "state.jobs": "Tarefas em segundo plano: {n}",
        "state.expires": "A ativação por ociosidade expira após {n} min sem disparar",
        "state.lastError": "Última tentativa falhou: {text}",
        "state.unreachable": "Estado do host inacessível; tentando de novo.",
        "state.cancel": "Desativar",
        "state.cancelling": "Processando…",
        "tab.countdown": "Contagem",
        "tab.force": "Forçar",
        "tab.immediate": "Imediato",
        "tab.clock": "Agendamento",
        "countdown.summary": "Espera todas as sessões ficarem ociosas e inicia uma contagem regressiva do Windows.",
        "countdown.g1": "Gatilho: todas as sessões do DSH param de trabalhar e ficam quietas por N segundos.",
        "countdown.g2": "O Windows então faz a contagem, que pode ser cancelada com Desativar ou shutdown /a.",
        "countdown.g3": "Um aplicativo bloqueante mantém o aviso na tela em vez de ser fechado, o que é bom quando há documentos não salvos.",
        "countdown.g4": "Melhor para: deixar uma tarefa longa terminar e o computador se desligar sozinho.",
        "countdown.grace": "Período de ociosidade (s)",
        "countdown.countdown": "Contagem regressiva (s)",
        "countdown.action": "Ativar",
        "force.summary": "Mesmo gatilho da Contagem, mas fecha programas bloqueantes com /f.",
        "force.g1": "Usa a mesma verificação de ociosidade; a única diferença é a opção /f.",
        "force.g2": "Trabalho não salvo em outros programas é perdido, incluindo formulários do navegador e rascunhos do editor.",
        "force.g3": "Melhor para: nada precisa ser salvo ou um programa continua bloqueando o desligamento.",
        "force.g4": "Cancele do mesmo jeito que na Contagem.",
        "force.action": "Ativar (forçar)",
        "immediate.summary": "Desliga assim que todas as sessões estiverem ociosas, sem contagem regressiva.",
        "immediate.g1": "Executa shutdown /t 0 no momento em que o período de ociosidade termina.",
        "immediate.g2": "Sem janela para cancelar: o computador desliga logo após o comando.",
        "immediate.g3": "Melhor para: tudo está salvo e você quer desligar já.",
        "immediate.g4": "Evite combinar com a opção de ignorar tarefas em segundo plano.",
        "immediate.action": "Ativar agora",
        "clock.summary": "Desliga em um horário definido, independentemente da atividade das sessões.",
        "clock.g1": "Dispara exatamente naquele horário, mesmo que haja sessões em execução.",
        "clock.g2": "O timer é do Windows, então sair do DSH não importa; suspensão ou queda de energia ainda podem cancelá-lo.",
        "clock.g3": "Só são aceitos horários futuros, e um horário que já passou hoje vale para amanhã.",
        "clock.g4": "Cancele com Desativar ou shutdown /a.",
        "clock.time": "Horário do desligamento",
        "clock.target": "Executa às {time}",
        "clock.invalid": "Informe um horário",
        "clock.action": "Agendar",
        "common.dry": "Simulação: registra o comando, sem desligar",
        "common.ignoreJobs": "Ignorar tarefas em segundo plano (por exemplo, um dev server)",
        "common.jobsHint": "Há tarefas em segundo plano em execução e elas vão adiar o desligamento; marque a opção acima para ignorá-las."
      }
    }

    let locale = null

    /** The typed Remote gateway; the remote-connection namespace is mounted by
     * the shipped client package before it skips its own desktop registration. */
    let remoteGateway = null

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

    const LANGUAGE_TAGS = {
      zh: 'zh-CN',
      en: 'en-GB',
      ja: 'ja-JP',
      es: 'es-ES',
      fr: 'fr-FR',
      de: 'de-DE',
      ru: 'ru-RU',
      pt: 'pt-BR',
    }

    function languageTag() {
      const active = locale === null ? 'en' : locale.getSnapshot().active
      return Object.hasOwn(LANGUAGE_TAGS, active) ? LANGUAGE_TAGS[active] : 'en-GB'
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
            // The brand fill flips lightness per theme, so the readable foreground
            // is the page background rather than a hard-coded white.
            color: 'var(--dsw-alias-bg-base)',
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

    /**
     * A replacement for the settings page the desktop build hides: it fetches
     * the owner login link so another browser can sign in.
     */
    function RemoteLinkSection() {
      const t = useTranslate()
      const [busy, setBusy] = React.useState(false)
      const [link, setLink] = React.useState('')
      const [error, setError] = React.useState('')
      const [copied, setCopied] = React.useState(false)

      const fetchLink = async () => {
        setBusy(true)
        setError('')
        setCopied(false)
        try {
          const connection = remoteGateway === null ? undefined : remoteGateway.remoteConnection
          if (connection === undefined || connection === null) {
            throw new Error('remoteConnection is not available in this client')
          }
          const value = await connection.loginUrl()
          setLink(typeof value === 'string' ? value : String(value))
        } catch (failure) {
          setError(String(failure?.message ?? failure))
        } finally {
          setBusy(false)
        }
      }

      const copy = async () => {
        try {
          await navigator.clipboard.writeText(link)
          setCopied(true)
        } catch (failure) {
          setError(String(failure?.message ?? failure))
        }
      }

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 720, padding: '8px 4px' } },
        h('h2', { style: { margin: 0, fontSize: 16, fontWeight: 650 } }, t('remote.title')),
        h('p', { style: { margin: 0, fontSize: 13, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.6 } }, t('remote.hint')),
        h(
          'div',
          { style: { display: 'flex', gap: 10, alignItems: 'center' } },
          h('button', {
            type: 'button',
            disabled: busy,
            onClick: fetchLink,
            style: {
              ...BUTTON,
              background: 'var(--dsw-alias-brand-primary)',
              color: 'var(--dsw-alias-bg-base)',
              opacity: busy ? 0.6 : 1,
              cursor: busy ? 'default' : 'pointer',
            },
          }, busy ? '…' : t('remote.fetch')),
          link === ''
            ? null
            : h('button', {
              type: 'button',
              onClick: copy,
              style: {
                ...BUTTON,
                fontWeight: 500,
                background: 'transparent',
                color: 'var(--dsw-alias-label-primary)',
                border: '1px solid var(--dsw-alias-border-l2)',
              },
            }, copied ? t('remote.copied') : t('remote.copy')),
        ),
        link === ''
          ? null
          : h('textarea', {
            readOnly: true,
            value: link,
            rows: 3,
            onFocus: (event) => event.target.select(),
            style: {
              ...INPUT,
              width: '100%',
              height: 'auto',
              padding: 10,
              resize: 'vertical',
              fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace',
              fontSize: 12,
              wordBreak: 'break-all',
            },
          }),
        error === ''
          ? null
          : h('p', { style: { margin: 0, fontSize: 12.5, color: 'var(--dsw-alias-state-error-primary)' } }, t('remote.error', { text: error })),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const service = ctx.get('locale')
        const disposers = []
        if (service !== undefined) {
          locale = service
          for (const language of Object.keys(DICT)) {
            disposers.push(service.register(NS, language, DICT[language]))
          }
        }
        ctx.effect(() => () => {
          for (const dispose of disposers) dispose()
          locale = null
        })

        // `remote` may activate after this module; wait for it instead of reading
        // a possibly absent service once.
        ctx.inject(['remote'], (scope) => {
          remoteGateway = scope.remote
          scope.effect(() => () => {
            remoteGateway = null
          })
          scope.slots.inject('settings.section', () => scope.slots.register({
            name: 'settings.section',
            id: 'poweroff-remote-link',
            order: 26,
            label: () => {
              const translate = locale === null ? null : locale.bind(NS)
              const title = translate === null ? '' : translate('remote.title')
              return title === '' || title === 'remote.title' ? '远程连接' : title
            },
          }, RemoteLinkSection))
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
