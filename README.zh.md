# 自动关机（DSH 插件，v1.2）

**[English](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.md) | [日本語](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.ja.md) | [한국어](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.ko.md) | [简体中文](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.zh.md)**

一个 DSH 插件：等**所有** DSH 会话都空闲下来时，执行 Windows 关机。挂着任务跑完的机器自己断电，不用整夜开着。

它不是靠模型记住的倒计时——插件盯的是宿主自己的 agent 生命周期，所以追加回合、子代理、工作流、后台任务都会自动推迟关机，不需要有人想起来再交代一句。

## 安装

在 DSH 插件市场的「发现」页安装（先按[索引一节](#自建插件市场索引)把市场指向本仓库），或在 **插件 → 添加插件** 里选择本地目录：

```powershell
git clone https://github.com/Abyss-sword/dsh-poweroff-when-idle.git
```

bundle 只插入一个 Host 插件，不需要任何配置。卸载时在插件管理里移除这个 bundle 即可。

## 用法

| 操作 | 命令 | 工具 |
| --- | --- | --- |
| 武装 | `/poweroff` | `poweroff_when_idle` |
| 查看 | `/poweroff-status` | `poweroff_control`（`status`） |
| 取消 | `/poweroff-cancel` | `poweroff_control`（`cancel`） |

也可以直接在对话里说「全部做完就关机」，代理会替你调用 `poweroff_when_idle`。

侧边栏也有入口：打开「空闲后自动关机」，选好关机方式、静默等待和倒计时，点「武装」即可，不用发消息。面板和命令共用一套状态机，在哪边操作都会立刻反映到另一边。
设置里另有一页「远程连接」：桌面端隐藏了官方页面，这里可以直接取登录链接，用来给另一个浏览器登录。

```text
/poweroff                # 默认：静默 90 秒，再走 60 秒倒计时
/poweroff force          # 倒计时 + /f，强制关闭阻塞的程序
/poweroff immediate      # 立即关机，没有取消窗口
/poweroff 300            # 自定义倒计时秒数
/poweroff grace=300      # 自定义倒计时开始前的静默期（秒）
/poweroff --dry-run      # 只记录命令行，不真的执行
/poweroff --ignore-jobs  # 不等后台任务
/poweroff at 23:30      # 到点关机（时间已过则按明天算）
```

工具参数与命令一一对应：`mode`、`grace_seconds`、`countdown_seconds`、`expires_minutes`、`dry_run`、`ignore_background_jobs`。

插件加载时**不武装**：没有 `/poweroff` 或工具调用，它永远不会关机。

## 怎么判断「全做完了」

- **`agent/status`** 带着每个存活 agent 的 `idle` ⇄ `running` 跃迁。插件维护「正在运行的会话」集合，集合空了才开始静默计时。
- **子代理与工作流**（`subagent/*`、`workflow/*`）拨同一个时钟，所以活得比父回合久的任务同样会推迟关机。
- **后台任务**（`run_in_background`）从宿主的 `jobs` 注册表读取。只算有归属会话的作业——无归属的条目来自不针对任何会话的维护性工作。到底是什么在拦着，`/poweroff-status` 会点名。
- **工具调用算自己这一轮**：插件加载时已经在跑的回合照样计入，所以在你干活时武装不会把机器关掉。
- **任何活动都会撤销已排定的倒计时**：哪怕 `shutdown.exe /s` 正在返回途中，只要会话重新开工，插件就执行 `shutdown.exe /a`，等下一个静默期。武装状态保留。

静默期走完且确实没东西在跑，插件才执行
`C:\Windows\System32\shutdown.exe /s /t <n>`。此后倒计时归 Windows 管，DSH 退出也不影响。

## 安全边界

- **默认关闭。** 12 小时未触发的武装会自动失效（`expires_minutes`），所以忘了取消也不会在第二天下午突然断电。
- **两段式。** 先静默（`grace_seconds`，默认 90 秒），再进入 Windows 自己的倒计时（默认 60 秒），这段时间你仍然看得见也能取消。
- **`countdown` 不强关。** 有未保存内容的程序可以挡住它，Windows 会把提示留在屏幕上而不是直接关掉。`force` 会加 `/f`，`immediate` 连窗口都没有——两者都可能让别的程序丢数据。
- **取消就是取消。** `/poweroff-cancel` 撤销待执行的倒计时并解除武装；在对话里回话只是推迟，不算取消。
- **仅 Windows。** 其他平台会直接返回明确提示，不会武装一个根本跑不起来的关机。

## 验证它真的在工作

武装一个足够长、能取消的倒计时，观察状态：

```text
/poweroff 300
/poweroff-status     # 先看静默期，再看到已排定的倒计时
/poweroff-cancel     # 撤销倒计时，机器继续开着
```

想完整跑一遍又不想真关机，用 `--dry-run`：它只把精确的 `shutdown.exe` 命令行写进日志。宿主日志在 DSH 桌面端的日志文件里，每次武装、静默、撤销、失败都带 `[poweroff-when-idle]` 前缀记录。

## 自建插件市场索引

仓库自带 format-1 市场索引 [market/index.json](market/index.json)（图标以 data URL 内嵌，不需要另外托管）。把它加进 DSH 插件市场的索引列表，就能在「发现」页安装：

```yaml
- id: plugin-market
  name: "@deepseek-ai/dsh-plugin-market"
  config:
    indexes:
      - https://cdn.jsdelivr.net/gh/Abyss-sword/dsh-poweroff-when-idle@main/market/index.json
```

`raw.githubusercontent.com` 同样可用，jsDelivr 只是镜像。索引里钉死了 git commit——发布新版本后重新运行 `node scripts/gen-market-index.mjs` 并提交（`scripts/validate-market-index.mjs` 会按官方 format-1 规则校验）。

## 兼容性与免责

- 在 DSH `0.2.3-alpha.2` 上构建并验证。它依赖宿主事件（`agent/status`、`agent/disposed`、`subagent/*`、`workflow/*`）和 `jobs` 注册表，未来的 DSH 版本可能改变这些接口。
- 插件只会用 `/s`、`/f`、`/t`、`/c`、`/a` 调用 `shutdown.exe`，不碰任何其他系统设置。
- 在 Windows 11 上验证：单元测试覆盖状态机；排定、撤销与参数引用等路径都对着真实的 `shutdown.exe` 跑过一遍。

## 许可

[MIT](LICENSE) © 2026 Abyss-sword
