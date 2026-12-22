# 전체 진행 순서 (단계별 안내)

> 1단계는 완료. 지금은 **2단계**예요. 한 단계씩 끝내고 다음으로 가요.
> 막히면 화면 캡처나 오류 메시지를 그대로 Claude에게 붙여 주세요.

---

## 1. Atlassian 가입 ✅ 완료
## 2. Jira 사이트 생성 (브라우저, 10분) ← 지금 여기
개발자용 무료 사이트를 만들어요. 일반 무료 체험과 달리 기간 제한 없이 개발·테스트용으로 쓸 수 있어요.

1. 브라우저에서 http://go.atlassian.com/cloud-dev 열기
2. 1단계에서 가입한 Atlassian 계정으로 로그인 (이미 로그인돼 있으면 넘어가요)
3. **사이트 이름** 입력 → 이게 주소가 돼요
   - 예: `tracegap-dev` → `https://tracegap-dev.atlassian.net`
   - 영어 소문자, 숫자, `-`만. 이미 쓰는 이름이면 다른 이름으로
4. 동의 체크 → **Agree / Create** 같은 버튼 누르기
5. 몇 분 기다리면 사이트가 열려요. 처음 질문(팀 이름, 역할 등)은 아무거나 고르거나 **건너뛰기(Skip)**
6. 주소창의 사이트 주소(`https://xxxx.atlassian.net`)를 **메모장에 적어 두기** → 6단계에서 써요

⚠ 이 무료 개발 사이트는 Rovo 채팅이 안 보일 수 있어요. 9단계에서 확인하고, 없으면 그때 데모 사이트를 하나 더 만들어요.
(화면 문구는 조금 다를 수 있어요. 막히면 화면을 캡처해서 보내 주세요.)

---

## 3. Jira 기본 기능 파악 + 프로젝트 만들기 (브라우저, 20분)

### 3-1. 프로젝트 만들기
1. 사이트 주소로 들어가서 Jira 열기
2. 왼쪽 메뉴 **프로젝트(Projects)** 옆 **+** → **프로젝트 만들기(Create project)**
3. 템플릿: **소프트웨어 개발 → 칸반(Kanban)** → **템플릿 사용**
   - 칸반이 안 보이면 **빈 프로젝트(Blank project)**도 괜찮아요. 대신 3-2에서 "하위 작업"과 "완료로 옮기기"가 되는지 꼭 확인
   - 하위 작업이 안 보이면: 프로젝트 설정 → **작업 유형(Work types / Issue types)** → **하위 작업(Subtask)** 추가
4. 유형: **팀 관리형(Team-managed)** 선택 (설정이 쉬워요)
5. 이름: `Quality Cases` / 키(Key): `QA` → **프로젝트 만들기**
   - 키가 QA면 이슈 번호가 QA-1, QA-2...로 나와요. 데모 과거 사례(QA-101 등)와 맞춰요.

### 3-2. 꼭 알아 둘 기능 5가지 (직접 눌러 보기)
| 기능 | 해 볼 것 | 우리 앱에서 쓰는 곳 |
|---|---|---|
| 이슈 만들기 | 위쪽 **+ 만들기** → 제목 `Customer A/B bolt fracture` → 만들기 | 품질 사건 1건 = 이슈 1개 |
| 이슈 화면 | 방금 만든 이슈 클릭 → 큰 화면으로 열기 | **TraceGap 패널**이 여기에 붙어요 |
| 하위 작업 | 이슈 화면 → **하위 작업 추가** → 아무거나 1개 만들기 → 지우기 | 위치별 조치 작업 자동 생성 |
| 상태 바꾸기 | 이슈 오른쪽 위 **해야 할 일** 버튼 → 진행 중 → 완료 | "완료"로 옮길 때 **종결 차단** |
| 앱 메뉴 | 위쪽 메뉴 **앱(Apps)** 눌러 보기 | TraceGap 데이터 올리기 화면이 여기에 생겨요 |

- 다 했으면 연습용 이슈는 지우지 말고 남겨 두세요 (7단계에서 써요).
- 팀원 B 초대: 오른쪽 위 ⚙ → **사용자 관리** → **사용자 초대** → 이메일 입력

---

## 4. Node.js, Forge CLI 설치 (PC·터미널, 15분)

### 4-1. Node.js
1. https://nodejs.org 접속 → **LTS** 버튼으로 내려받아 설치 (설치 화면은 계속 "다음")
2. 터미널 열기
   - Windows: 시작 → `PowerShell` 검색 → 실행
   - Mac: Spotlight(⌘+Space) → `터미널`
3. `node --version` 입력 → `v22.` 또는 `v24.`로 시작하면 OK

### 4-2. Forge CLI
```bash
npm install -g @forge/cli@latest
forge --version
```
- 버전 숫자가 나오면 OK. Mac에서 권한 오류가 나도 `sudo`는 쓰지 말고 Claude에게 오류를 보내 주세요.

### 4-3. VS Code (8단계용, 지금 설치해 두기)
- https://code.visualstudio.com 에서 설치

---

## 5. Forge 로그인 + 예제 앱 만들기 (터미널, 15분)

### 5-1. API 토큰 만들기
1. https://id.atlassian.com/manage-profile/security/api-tokens 열기
2. **Create API token with scopes** → 이름 `forge`, 만료일 가장 길게 → **Next**
3. 앱 목록에서 **Forge** → **Next** → 권한은 그대로 → **Next** → **Create token**
4. **Copy** → 메모장에 붙여 두기 (창 닫으면 다시 못 봐요. 남에게 보내지 마세요)

### 5-2. 로그인
```bash
forge login
```
- 통계 동의 질문: 아무거나 / Email: 가입 이메일 / API token: 붙여넣기 (안 보여도 정상)
- `Logged in as ...` 나오면 성공

### 5-3. 예제 앱 만들기
1. 작업할 폴더로 이동 (예: 바탕화면)
   ```bash
   cd Desktop
   ```
2. 예제 만들기
   ```bash
   forge create --template jira-issue-panel-ui-kit
   ```
   - 앱 이름: `hello-world-app`
   - 다른 질문이 나오면 기본값(그냥 Enter). 환경을 물으면 `development`
3. 만든 폴더로 들어가기
   ```bash
   cd hello-world-app
   ```

---

## 6. 예제 앱 배포 + Jira 설치 (터미널, 10분)

```bash
forge deploy
forge install
```
- `forge install`에서 묻는 것
  - 제품(product): 화살표로 **Jira** 선택 → Enter
  - 사이트 주소: 2단계에서 메모한 `xxxx.atlassian.net` 입력 (https:// 없이)
  - 권한 허용 질문: `y`
- `Installation complete` 비슷한 문구가 나오면 성공

---

## 7. 예제 앱 작동 확인 (브라우저, 5분)
1. 3단계에서 만든 이슈 열기 (새로고침)
2. 이슈 제목 아래쪽(또는 오른쪽 위)의 **앱 버튼(네모 4개 모양)** 클릭
3. 목록에서 `hello-world-app` 선택 → 패널에 `Hello world!` 비슷한 글이 보이면 **성공** 🎉
- 제목 옆에 `(development)`가 붙는 건 정상이에요.

---

## 8. TraceGap 실제 기능 개발 (VS Code)
1. 공유 폴더의 `tracegap.zip`을 내려받아 압축 풀기 (예제 앱과 다른 폴더에)
2. VS Code → **파일 → 폴더 열기** → `tracegap` 폴더
3. VS Code 위쪽 메뉴 **터미널 → 새 터미널** 에서:
   ```bash
   npm run setup
   npm run check
   ```
   - 마지막 줄 `✅ 기획서 4장 숫자와 모두 일치`가 나오면 OK
4. 앱 등록 (TraceGap은 아직 Atlassian에 등록이 안 돼 있어요)
   ```bash
   forge register
   ```
   - 앱 이름: `TraceGap` → `manifest.yml`의 app.id가 자동으로 바뀌어요
5. 기능 개발은 기획서 10장 일정대로. 고칠 곳을 Claude에게 말하면 코드를 만들어 드려요.

## 9. 앱 재배포 + 기능 테스트 (터미널·브라우저)
```bash
npm run build:ui     # 화면 코드를 고쳤을 때
forge deploy
forge install        # TraceGap은 처음 한 번만 (사이트 주소 입력)
```
1. Jira 위쪽 **앱 → TraceGap** → **Load demo data**
2. 이슈 열기 → 앱 버튼 → **TraceGap** → Find candidates → HT-101 **Confirm**
3. 의심 14,000 / 추적률 96.4% / 관계도가 보이면 OK
- 매번 deploy가 귀찮으면 `forge tunnel` (저장하면 바로 반영, 끝낼 땐 Ctrl+C)
- 오류 보기: `forge logs`

### ⚠ Rovo 확인
- Jira 화면에 **Rovo / 채팅** 버튼이 있는지 확인하세요.
- 없으면 무료 사이트라서 그럴 수 있어요. 그럴 땐 `forge site provision`으로 데모 사이트(Rovo 포함, 90일)를 하나 더 만들어 `forge install --demo-site`로 설치해요.

## 10. 최종 검증 + 대회 제출 (브라우저, 12/22까지)
1. 워크플로에 종결 차단 붙이기: 프로젝트 설정 → 워크플로 → "완료" 전환 → 규칙 추가 → **TraceGap closure check**
2. 운영 환경 배포: `forge deploy -e production` → `forge install -e production`
3. 설치 링크 만들기: https://developer.console.atlassian.com → 내 앱 → TraceGap → **Distribution** → 공유 설정 → 설치 링크 복사
4. 데모 영상(5분 이내, 영어) 유튜브 공개 업로드
5. Devpost에 설치 링크 + 영상 링크 + 설명 제출 → 마감 **12/23(수) 05:00 KST** (목표 12/22 자정)
