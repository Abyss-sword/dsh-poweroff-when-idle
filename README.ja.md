# 自動シャットダウン（DSH プラグイン、v1.2）

**[日本語](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.ja.md) | [English](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.md) | [한국어](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.ko.md) | [简体中文](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.zh.md)**

**すべての** DSH セッションがアイドル状態になった時点で Windows をシャットダウンする
DSH プラグインです。無人で走らせているジョブが終わったらそのまま電源を切れるので、
朝まで起動したままにする必要がありません。

モデルが覚えておく必要のあるカウントダウンではありません。プラグインは Host 自身の
エージェントライフサイクルを監視しているため、追加のターン、サブエージェント、ワークフロー、
バックグラウンドジョブのいずれも、誰かが指示しなくてもシャットダウンを延期します。

## インストール

DSH プラグイン市場の Discover ページからインストールします（市場をこのリポジトリに
向ける方法は[索引の節](#セルフホストのプラグイン市場インデックス)を参照）。**Plugins → Add plugin**
からローカルディレクトリを指定する場合は次のとおりです。

```powershell
git clone https://github.com/Abyss-sword/dsh-poweroff-when-idle.git
```

このバンドルが挿入する Host プラグインは 1 つだけで、設定は不要です。アンインストールする
には、プラグインマネージャーからこのバンドルを削除します。

## 使い方

| 操作 | コマンド | ツール |
| --- | --- | --- |
| 予約 | `/poweroff` | `poweroff_when_idle` |
| 状態確認 | `/poweroff-status` | `poweroff_control`（`status`） |
| キャンセル | `/poweroff-cancel` | `poweroff_control`（`cancel`） |

「全部終わったら電源を切って」と伝えるだけでもかまいません。エージェントが
`poweroff_when_idle` を呼び出します。

サイドバーからも操作できます。**アイドル時に電源オフ**を開き、モード・静穏期間・
カウントダウンを決めて**予約**を押してください。パネルとコマンドは同じ状態機械を共有する
ため、どちらで操作してもすぐに反映されます。
設定に「リモート接続」ページも追加されます。デスクトップ版では公式ページが表示されないため、ここでログインリンクを取得できます。

```text
/poweroff                # 既定: 90 秒の静穏期間の後、60 秒のカウントダウン
/poweroff force          # ブロックしているプログラムも強制終了するカウントダウン (/f)
/poweroff immediate      # 即時シャットダウン。キャンセルの猶予なし
/poweroff 300            # カウントダウン秒数を指定
/poweroff grace=300      # カウントダウン開始前の静穏期間（秒）を指定
/poweroff --dry-run      # 実行せず、正確なコマンドラインをログに記録
/poweroff --ignore-jobs  # バックグラウンドジョブを待たない
/poweroff at 23:30      # 指定時刻にシャットダウン（過ぎていれば翌日）
```

ツールのパラメーターはフラグに対応しています：`mode`、`grace_seconds`、
`countdown_seconds`、`expires_minutes`、`dry_run`、`ignore_background_jobs`。

読み込み時点では何も予約されません。`/poweroff` もツール呼び出しもなければ、プラグインが
マシンの電源を切ることはありません。

## すべての完了を判断する仕組み

- **`agent/status`** は、稼働中のすべてのエージェントの `idle` ⇄ `running` 遷移を伝えます。
  プラグインは実行中セッション ID の集合を保持し、その集合が空になったときだけ
  静穏期間を開始します。
- **サブエージェントとワークフロー**（`subagent/*`、`workflow/*`）も同じタイマーを
  更新するため、親のターンより長く続く作業もシャットダウンを延期します。
- **バックグラウンドジョブ**（`run_in_background`）は Host の `jobs` レジストリから
  読み取ります。対象になるのは所有者が紐づいたジョブだけです。所有者のないエントリは、
  どのセッションも待っていないスコープ外のメンテナンス作業に由来するためです。
  何がブロックしているかは `/poweroff-status` が名前を挙げて示します。
- **ツール呼び出しは自分自身のターンも数えます**：プラグインの読み込み時点ですでにターンが
  実行中だったセッションも対象になるため、ターンの途中で予約しても、その最中に電源が
  落ちることはありません。
- **何らかの活動があれば、待機中のカウントダウンは取り消されます。** `shutdown.exe /s` が
  すでにスケジュールされた状態でセッションが実行を再開した場合、その起動処理がまだ進行中
  でも、プラグインは `shutdown.exe /a` を実行して次の静穏期間を待ちます。予約は維持されます。

静穏期間が満了し、何も実行されていなければ、プラグインは
`C:\Windows\System32\shutdown.exe /s /t <n>` を起動します。以降のカウントダウンは Windows
側の管理になるため、このプロセスが終了しても継続します。

## 安全性

- **既定では無効。** 実行されないままの予約は 12 時間で失効します（`expires_minutes`）。
  そのため、`/poweroff` を忘れていても翌日の午後に電源が切れることはありません。
- **2 段階。** 先に静穏期間（`grace_seconds`、既定 90）があり、その後に Windows 自身の
  カウントダウン（既定 60）が始まります。この段階でも状態を確認でき、キャンセルできます。
- **`countdown` は強制しません。** 未保存の作業があるプログラムはカウントダウンを停滞させる
  ことがあり、Windows はそのプログラムを閉じずにプロンプトを画面に残します。`force` は
  `/f` を追加し、`immediate` は猶予をまったく挟みません。どちらも他のプログラムの未保存の
  作業を失う可能性があります。
- **キャンセルはキャンセルです。** `/poweroff-cancel` は待機中のカウントダウンを中止し、
  予約を解除します。チャットで返信してもシャットダウンが延期されるだけで、取り消しには
  なりません。
- **Windows のみ。** 他のプラットフォームでは、実行できないシャットダウンを予約する代わりに、
  明確なメッセージを返します。

## 動作確認

キャンセル可能な長めのカウントダウンを予約し、状態を確認します。

```text
/poweroff 300
/poweroff-status     # 静穏期間を表示し、その後は予定されたカウントダウンを表示する
/poweroff-cancel     # カウントダウンを中止する。マシンは起動したまま
```

シャットダウンのリスクなしにエンドツーエンドで確認するには `--dry-run` を使います。実行される
`shutdown.exe` のコマンドラインを正確にログに記録し、実際には実行しません。Host のログは DSH
デスクトップのログファイルに出力され、予約、静穏期間、中止、失敗のすべてが
`[poweroff-when-idle]` プレフィックス付きで記録されます。

## セルフホストのプラグイン市場インデックス

リポジトリには format-1 形式の市場インデックスが [market/index.json](market/index.json) として
含まれています（アイコンは data URL として埋め込まれているため、他に何もホストする必要は
ありません）。DSH プラグイン市場のインデックス一覧に追加すると、Discover ページから
インストールできます。

```yaml
- id: plugin-market
  name: "@deepseek-ai/dsh-plugin-market"
  config:
    indexes:
      - https://cdn.jsdelivr.net/gh/Abyss-sword/dsh-poweroff-when-idle@main/market/index.json
```

`raw.githubusercontent.com` でも動作します。jsDelivr はそのミラーです。インデックスは
git commit を固定しているため、新しいバージョンを公開したら
`node scripts/gen-market-index.mjs` を実行し、更新をコミットしてください
（`scripts/validate-market-index.mjs` が公式の format-1 ルールに沿って検証します）。

## 互換性と免責事項

- DSH `0.2.3-alpha.2` を対象に構築・検証しています。Host のイベント（`agent/status`、
  `agent/disposed`、`subagent/*`、`workflow/*`）と `jobs` レジストリに依存しているため、
  将来の DSH リリースで変更される可能性があります。
- プラグインが `shutdown.exe` を実行するのは `/s`、`/f`、`/t`、`/c`、`/a` を付ける場合だけです。
  他のシステム設定には一切触れません。
- Windows 11 で検証済みです。単体テストは状態マシンをカバーしており、スケジューリング、中止、
  引数のクォート処理の各経路は実際の `shutdown.exe` に対して実行済みです。

## ライセンス

[MIT](LICENSE) © 2026 Abyss-sword
