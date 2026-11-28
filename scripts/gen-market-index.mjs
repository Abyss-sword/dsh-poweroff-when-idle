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
        en: 'Power off when idle',
        'zh-cn': '空闲后自动关机',
        ja: 'アイドル時に電源オフ',
        ko: '유휴 시 자동 종료',
      },
      description: {
        en: 'Arms a Windows shutdown for the moment every DSH session goes idle. Nothing is armed by default; /poweroff arms it and /poweroff-cancel aborts it.',
        'zh-cn': '所有 DSH 会话空闲后自动执行 Windows 关机。默认不武装，/poweroff 武装、/poweroff-cancel 取消。',
        ja: 'すべての DSH セッションがアイドルになった時点で Windows をシャットダウンします。既定では待機せず、/poweroff で待機、/poweroff-cancel で解除します。',
        ko: '모든 DSH 세션이 유휴 상태가 되면 Windows를 종료합니다. 기본값은 대기 없음이며 /poweroff로 대기, /poweroff-cancel로 취소합니다.',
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
