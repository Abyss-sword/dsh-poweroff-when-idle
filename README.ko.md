# 자동 종료 (DSH 플러그인, v1.2)

**[한국어](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.ko.md) | [English](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.md) | [日本語](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.ja.md) | [简体中文](https://github.com/Abyss-sword/dsh-poweroff-when-idle/blob/main/README.zh.md)**

**모든** DSH 세션이 유휴 상태로 전환되는 순간 Windows 종료를 실행하는 DSH 플러그인입니다.
그래서 무인으로 돌린 작업이 끝나는 시점에 전원을 끌 수 있고, 아침까지 컴퓨터를 켜 둘
필요가 없습니다.

모델이 기억해야 하는 카운트다운이 아닙니다. 플러그인은 Host 자체의 에이전트 수명 주기를
감시하므로, 후속 턴, 서브에이전트, 워크플로, 백그라운드 작업이 있으면 누가 따로 말하지
않아도 종료가 연기됩니다.

## 설치

DSH 플러그인 마켓의 Discover 페이지에서 설치하거나
([인덱스 섹션](#셀프-호스팅-플러그인-마켓-인덱스)을 참고해 마켓이 이 저장소를 가리키게
설정), 또는 **Plugins → Add plugin**에서 로컬 디렉터리로 추가하십시오:

```powershell
git clone https://github.com/Abyss-sword/dsh-poweroff-when-idle.git
```

번들은 Host 플러그인 하나를 추가하며 별도 설정은 필요하지 않습니다. 제거하려면 Plugin
Manager에서 번들을 삭제하십시오.

## 사용법

| 동작      | 명령               | 도구                          |
| --------- | ------------------ | ----------------------------- |
| 예약      | `/poweroff`        | `poweroff_when_idle`          |
| 상태 확인 | `/poweroff-status` | `poweroff_control` (`status`) |
| 취소      | `/poweroff-cancel` | `poweroff_control` (`cancel`) |

"모두 끝나면 전원을 꺼 주세요"라고 말해도 됩니다. 에이전트가 `poweroff_when_idle`을 대신
호출합니다.

사이드바에서도 조작할 수 있습니다. **유휴 시 자동 종료**를 열어 모드·유휴 기간·카운트다운을
정하고 **예약**을 누르면 됩니다. 패널과 명령은 같은 상태 머신을 공유하므로 어느 쪽에서
조작해도 즉시 반영됩니다.
설정에 "원격 연결" 페이지도 추가됩니다. 데스크톱 빌드는 공식 페이지를 숨기므로 여기서 로그인 링크를 가져올 수 있습니다.

```text
/poweroff                # 기본값: 90초 유휴 기간 후 60초 카운트다운
/poweroff force          # 종료를 막는 프로그램까지 강제 종료하는 카운트다운 (/f)
/poweroff immediate      # 즉시 종료, 취소 유예 없음
/poweroff 300            # 카운트다운 시간(초) 지정
/poweroff grace=300      # 카운트다운 시작 전 유휴 기간(초) 지정
/poweroff --dry-run      # 실행하지 않고 실제 명령줄을 로그에 기록
/poweroff --ignore-jobs  # 백그라운드 작업을 기다리지 않음
/poweroff at 23:30      # 지정 시각에 종료(이미 지났으면 내일)
```

도구 매개변수는 플래그와 대응합니다: `mode`, `grace_seconds`, `countdown_seconds`,
`expires_minutes`, `dry_run`, `ignore_background_jobs`.

로드 시점에는 아무것도 예약되지 않습니다. `/poweroff`나 도구 호출이 없으면 플러그인은
컴퓨터를 끄지 않습니다.

## 모든 작업이 끝났는지 판단하는 방법

- **`agent/status`**는 살아 있는 모든 에이전트의 `idle` ⇄ `running` 전환을 전달합니다.
  플러그인은 실행 중인 세션 ID 집합을 유지하고, 그 집합이 비었을 때만 유휴 기간을
  시작합니다.
- **서브에이전트와 워크플로**(`subagent/*`, `workflow/*`)도 같은 시계를 갱신하므로, 부모의
  턴보다 오래 유지되는 작업도 종료를 연기합니다.
- **백그라운드 작업**(`run_in_background`)은 Host의 `jobs` 레지스트리에서 읽습니다. 소유자가
  연결된 작업만 집계합니다. 소유자가 없는 항목은 어떤 세션도 기다리지 않는 범위 밖 유지보수
  작업에서 생기기 때문입니다. 차단 중인 항목은 `/poweroff-status`가 이름으로 알려 줍니다.
- **도구 호출은 자신의 턴을 집계합니다**: 플러그인이 로드될 때 이미 턴이 실행 중이던 세션도
  집계되므로, 턴 도중에 예약해도 컴퓨터가 작업 중에 꺼지는 일은 없습니다.
- **어떤 활동이든 대기 중인 카운트다운을 취소합니다.** `shutdown.exe /s`가 이미 예약된
  상태에서 세션이 실행을 시작하면, 해당 프로세스가 아직 실행 중인 경우에도 플러그인은
  `shutdown.exe /a`를 실행하고 다음 유휴 기간을 기다립니다. 예약은 그대로 유지됩니다.

아무것도 실행되지 않는 채로 유휴 기간이 지나면 플러그인은
`C:\Windows\System32\shutdown.exe /s /t <n>`을 실행합니다. 그다음 카운트다운은 Windows가
관리하므로 이 프로세스가 종료되어도 유지됩니다.

## 안전성

- **기본은 비활성.** 실행되지 않은 예약은 12시간 후 만료되므로(`expires_minutes`),
  `/poweroff`를 잊어버려도 다음 날 오후에 컴퓨터가 꺼지는 일은 없습니다.
- **2단계.** 먼저 유휴 기간(`grace_seconds`, 기본값 90초)이 지나고, 그다음에야 Windows가
  자체 카운트다운(기본값 60초)을 시작하며, 이 카운트다운은 여전히 화면에서 확인하고 취소할
  수 있습니다.
- **`countdown` 모드는 강제 종료하지 않습니다.** 저장하지 않은 작업이 있는 프로그램이
  카운트다운을 멈춰 세울 수 있으며, Windows는 그 프로그램을 닫지 않고 종료 확인 창을 화면에
  유지합니다. `force`는 `/f`를 추가하고 `immediate`는 취소 유예 시간을 완전히 생략하므로,
  둘 다 다른 프로그램의 저장하지 않은 작업을 잃을 수 있습니다.
- **취소는 취소입니다.** `/poweroff-cancel`은 대기 중인 카운트다운을 중단하고 예약을
  해제합니다. 채팅에서 답변만 보내면 종료가 연기될 뿐 취소되지는 않습니다.
- **Windows 전용.** 다른 플랫폼에서는 실행할 수 없는 종료를 예약하는 대신 명확한 안내
  메시지를 반환합니다.

## 동작 확인

취소 가능한 긴 카운트다운을 예약하고 상태를 확인하십시오:

```text
/poweroff 300
/poweroff-status     # 유휴 기간을 먼저 보여 주고, 이어서 예약된 카운트다운을 표시
/poweroff-cancel     # 카운트다운을 중단하며, 컴퓨터는 켜진 상태로 유지
```

종료 위험 없이 전체 흐름을 끝까지 확인하려면 `--dry-run`을 사용하십시오. 실제
`shutdown.exe` 명령줄을 로그에 기록할 뿐 실행하지는 않습니다. Host 로그는 DSH 데스크톱 로그
파일에 기록되며, 예약, 유휴 기간, 중단, 실패는 모두 `[poweroff-when-idle]` 접두사로
남습니다.

## 셀프 호스팅 플러그인 마켓 인덱스

저장소에는 포맷 1 형식의 마켓 인덱스가 [market/index.json](market/index.json)에 포함되어
있습니다(아이콘은 데이터 URL로 내장되어 있어 따로 호스팅할 것은 없습니다). DSH 플러그인
마켓의 인덱스 목록에 추가하면 Discover 페이지에서 설치할 수 있습니다:

```yaml
- id: plugin-market
  name: "@deepseek-ai/dsh-plugin-market"
  config:
    indexes:
      - https://cdn.jsdelivr.net/gh/Abyss-sword/dsh-poweroff-when-idle@main/market/index.json
```

`raw.githubusercontent.com`도 동작하며, jsDelivr는 미러입니다. 인덱스는 git 커밋을
고정하므로, 새 버전을 배포한 뒤에는 `node scripts/gen-market-index.mjs`를 실행하고 변경
사항을 커밋하십시오(`scripts/validate-market-index.mjs`가 공식 포맷 1 규칙에 맞는지
검증합니다).

## 호환성 및 면책 고지

- DSH `0.2.3-alpha.2` 기준으로 빌드하고 검증했습니다. Host 이벤트(`agent/status`,
  `agent/disposed`, `subagent/*`, `workflow/*`)와 `jobs` 레지스트리에 의존하므로, 향후 DSH
  릴리스에서는 이들이 변경될 수 있습니다.
- 플러그인은 `shutdown.exe`를 `/s`, `/f`, `/t`, `/c`, `/a` 옵션으로만 실행하며, 다른 시스템
  설정은 건드리지 않습니다.
- Windows 11에서 검증했습니다. 단위 테스트가 상태 머신을 검증하며, 예약, 중단, 인자 인용
  경로는 실제 `shutdown.exe`를 대상으로 실행해 확인했습니다.

## 라이선스

[MIT](LICENSE) © 2026 Abyss-sword
