/**
 * Generate market/index.json (DSH plugin-market index format 1) for this plugin.
 *
 * The index pins the current git commit and the package.json version. Commit the
 * plugin first, then run this script and commit the result, because the entry has
 * to name the commit that already contains the code.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const read = (file) => fs.readFileSync(path.join(root, file))
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
const pkg = JSON.parse(read('package.json').toString('utf8'))
const icon = `data:image/svg+xml;base64,${read('icon.svg').toString('base64')}`
const publishTimestamp = Math.floor(Date.now() / 1000)
const repository = 'https://github.com/Abyss-sword/dsh-poweroff-when-idle'

const index = {
  format: 1,
  title: { en: 'Abyss-sword DSH plugins', 'zh-cn': 'Abyss-sword DSH 插件' },
  description: {
    en: 'DSH desktop plugins maintained by Abyss-sword.',
    'zh-cn': 'Abyss-sword 维护的 DSH 桌面插件。',
  },
  metadata: {
    categories: {
      desktop: { title: { en: 'Desktop & Apps', 'zh-cn': '桌面与应用' } },
      utility: { title: { en: 'Utilities', 'zh-cn': '工具' } },
    },
  },
  plugins: [
    {
      name: pkg.name,
      title: {
        en: 'Auto shutdown',
        'zh-cn': '自动关机',
        ja: '自動シャットダウン',
        ko: '자동 종료',
      },
      description: {
        en: 'Shuts Windows down when every DSH session is idle, or at a time you schedule. The sidebar Auto shutdown panel offers countdown, force, immediate, and scheduled modes.',
        'zh-cn': '所有会话空闲后关机，也可以按指定时间关机。侧边栏「自动关机」面板提供倒计时、强制、立即和定时四种方式。',
        ja: 'すべてのセッションがアイドルになったとき、または指定時刻に Windows をシャットダウンします。サイドバーの「自動シャットダウン」パネルで 4 つの方式を選べます。',
        ko: '모든 세션이 유휴 상태가 되거나 지정한 시각에 Windows를 종료합니다. 사이드바 "자동 종료" 패널에서 네 가지 방식을 선택할 수 있습니다.',
      },
      icon,
      author: 'Abyss-sword',
      homepage: `${repository}#readme`,
      repository: { url: repository },
      metadata: {
        category: 'desktop',
        keywords: ['dsh', 'dsh-plugin', 'deepseek-harness', 'poweroff', 'shutdown', 'idle', 'windows'],
      },
      versions: [
        {
          version: pkg.version,
          publishTimestamp,
          source: { type: 'git', url: repository, commit },
          engines: { dsh: pkg.engines.dsh },
        },
      ],
    },
  ],
}

fs.mkdirSync(path.join(root, 'market'), { recursive: true })
fs.writeFileSync(path.join(root, 'market', 'index.json'), JSON.stringify(index, null, 2) + '\n')
console.log(JSON.stringify({ file: 'market/index.json', version: pkg.version, commit, iconSourceBytes: read('icon.svg').length }))
