# TraceGap (Codegeist 2026)

외주 공정 불량의 **원인 배치 후보**를 찾고, 그 배치를 거친 볼트가 **어디에 몇 개 있는지** 추적하고,
다 확인될 때까지 **사건 종결을 막는** Jira 앱이에요. 기획서: `docs/plan/team_plan_v4.md`

> **처음 보는 분은 [`docs/HANDOFF.md`](docs/HANDOFF.md)부터 읽어 주세요.** 지금 상태, Jira 설정 방법, 남은 일이 다 있어요. AI 도구용 설명은 `AGENTS.md`.

## 폴더 안내 (어디에 뭐가 있나)

| 폴더·파일 | 내용 | 누가 주로 봐요 |
|---|---|---|
| `data/sample/` | 데모용 가상 데이터 (기획서 4장 숫자 기준) | 팀원 B |
| `data/templates/` | 업체에 나눠 줄 빈 양식 (제목 줄만) | 팀원 B |
| `src/engine/` | **계산 엔진** (원인 후보, 영향 범위, 4가지 분류, 종결 검사). Jira 없이도 돌아가요 | 팀원 A |
| `src/resolvers.js` | 화면에서 부르는 백엔드 함수 | 팀원 A |
| `src/validator.js` | 종결 차단 (Jira 워크플로 검증기) | 팀원 A |
| `src/rovo.js` | Rovo 과거 사례 검색 | 팀원 A |
| `static/app/` | 화면 (React). 이슈 패널과 전역 페이지를 같이 만들어요 | 팀원 A |
| `manifest.yml` | Forge 앱 설정 (어느 화면에 무엇을 붙일지) | 팀원 A |
| `scripts/check-demo.js` | 샘플 데이터로 계산해서 기획서 숫자가 맞는지 확인 | 둘 다 |
| `docs/SETUP.md` | **처음 설치하는 방법 (꼭 먼저 읽기)** | 둘 다 |

## 자주 쓰는 명령

```bash
npm run setup     # 처음 한 번: 필요한 프로그램 설치 + 화면 빌드
npm run check     # 계산이 기획서 숫자와 맞는지 확인 (Jira 없이 됨)
npm run sample    # data/sample 을 고쳤으면 실행 (앱에 들어갈 데모 데이터 갱신)
npm run build:ui  # 화면 코드를 고쳤으면 실행
forge deploy      # Jira 사이트에 올리기
```

## 지금 상태 (12/20)

- ✅ Jira 기능 9개 모두 실제 사이트에서 확인 완료 (자세히: `docs/HANDOFF.md` 4장)
- ✅ `npm run check` 결과가 기획서 4장 숫자와 모두 일치
- ⬜ 12/21 오류 수정·영상 대본, 12/22 운영 배포·영상·제출 (`docs/HANDOFF.md` 7장)

## 데이터 규칙 요약

- 업체 기록 한 줄 = 업체가 받은 하위배치 하나를 처리한 결과
- `in_sub_batch`: 앞 공정의 바스켓 번호(없으면 배치 번호). 여러 개를 합쳤으면 `BK-02+BK-04`
- `sent_to`: 다음 업체 이름, 우리 공장으로 돌아오면 `OUR_PLANT`, 업체가 아직 갖고 있으면 `VENDOR_HOLD`
- 공정 이름·순서·검사 기준: `data/sample/process_config.json` / 현상 → 의심 공정: `symptom_map.json`
