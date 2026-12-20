# 처음 설치하기 (직접 해야 하는 일)

Claude는 여러분 Atlassian 계정으로 로그인할 수 없어서, 아래 1~4는 직접 해야 해요.
**팀원 A 한 명만** 하면 되고, 팀원 B는 같은 사이트에 초대받으면 돼요.

## 1. Node.js 설치 (5분)
- https://nodejs.org 에서 **LTS 버전(22 또는 24)** 설치
- 터미널에서 확인: `node --version` → v22.x 또는 v24.x

## 2. Forge CLI 설치 + 로그인 (10분)
1. `npm install -g @forge/cli`  (Mac은 sudo 쓰지 마세요)
2. **API 토큰 만들기** (토큰 = Forge CLI가 내 계정으로 로그인할 때 쓰는 비밀번호 대신 쓰는 열쇠)
   1. 이 주소 열기: https://id.atlassian.com/manage-profile/security/api-tokens (Atlassian 계정이 없으면 여기서 가입)
   2. **Create API token with scopes** 버튼 누르기
   3. 이름: `forge` / 만료일: 가장 긴 기간 → **Next**
   4. 앱 고르는 화면에서 **Forge** 선택 → **Next**
   5. 권한(scope)은 미리 체크된 그대로 → **Next** → **Create token**
   6. 나온 토큰 옆 **Copy** 눌러 메모장에 붙여 두기
      ⚠ 창을 닫으면 다시 볼 수 없어요. 잃어버리면 새로 만들면 돼요. 남에게 보내지 마세요.
3. `forge login` 실행
   - 통계 수집 동의 질문 → 아무거나 (y/n)
   - Email: Atlassian 가입 이메일
   - API token: 메모장의 토큰 붙여넣기 (화면에 안 보여도 정상) → Enter
   - `Logged in as ...` 가 나오면 성공

## 3. Jira 개발 사이트 만들기 (10분)
**데모 개발 사이트**를 써요. Jira와 Rovo가 들어 있고 90일 동안 무료예요.
(무료 개발 사이트는 Rovo 채팅이 안 보인다는 Codegeist 2026 참가자 글이 있어서, Rovo 보너스를 위해 데모 사이트를 추천해요.)

1. 2번(로그인)을 먼저 끝내 두기
2. Forge CLI를 최신으로 올리기
   ```bash
   npm install -g @forge/cli@latest
   ```
3. 사이트 만들기
   ```bash
   forge site provision
   ```
   - 만드는 동안 진행 상태가 표시돼요. 기다리면 돼요.
   - 중간에 창을 닫거나 Ctrl+C를 눌러도 만들기는 계속돼요. 나중에 같은 명령을 다시 치면 결과를 볼 수 있어요.
4. 끝나면 **사이트 이름, 주소(URL), 만료일**이 나와요. 주소를 메모장에 적어 두세요. (예: `https://xxxx.atlassian.net`)
5. 브라우저에서 그 주소를 열고, 토큰을 만든 Atlassian 계정으로 로그인해서 Jira가 보이는지 확인
6. 팀원 B 초대: 사이트 오른쪽 위 ⚙ 설정 → **사용자 관리(User management)** → 사용자 초대 → 팀원 B 이메일 입력
   (메뉴 이름은 화면마다 조금 다를 수 있어요)

**이럴 땐 이렇게**
- `forge site provision` 명령이 없다고 나옴 → 2번 명령으로 CLI를 다시 최신으로 올리기
- "사이트가 없다(no sites available)" → 잠깐 사이트가 부족한 거예요. 조금 뒤에 다시 시도
- 이미 데모 사이트가 있으면 새로 만들지 않고 그 사이트를 다시 보여줘요 (한 사람당 1개)
- 90일이 지나 만료되면 `forge site provision`을 다시 실행

## 4. 앱 등록 + 올리기 + 설치 (15분)
이 폴더(`tracegap`)를 내 컴퓨터로 복사한 다음, 그 안에서:
```bash
npm run setup        # 프로그램 설치 + 화면 빌드
npm run check        # ✅ 기획서 4장 숫자와 모두 일치 가 나오면 OK
forge register       # 앱 이름: TraceGap → manifest.yml 의 app.id가 자동으로 바뀜
forge deploy
forge install --demo-site     # (기존 사이트면: forge install → Jira 선택 → 사이트 주소 입력)
```

## 5. 처음 써 보기
1. Jira 상단 **앱 → TraceGap** → **Load demo data**
2. Jira 프로젝트에 이슈 하나 만들기 (예: "Customer A/B bolt fracture")
3. 이슈 화면의 **TraceGap** 패널 → Find candidates → HT-101 **Confirm**
4. 14,000 / 96.4% / 관계도가 보이면 성공

## 6. 종결 차단 붙이기 (12/22, 관리자 작업)
프로젝트 설정 → 워크플로 → 편집 → "완료(Done)"로 가는 전환 선택 → 규칙 추가 → **TraceGap closure check** → 게시

## 문제가 생기면
- 화면 코드를 고친 뒤 안 바뀌면: `npm run build:ui` 후 `forge deploy`
- 오류 내용 보기: `forge logs`
- 고칠 때마다 deploy가 귀찮으면: `forge tunnel` (저장하면 바로 반영)
- 오류 메시지를 그대로 복사해서 Claude에게 붙여 주면 같이 고쳐요

## (선택) GitHub에 올리기
두 명이 같이 고치려면 GitHub 저장소가 편해요. 저장소를 만들고 Claude 프로젝트 설정(Project settings → resources)에서 연결하면, Claude가 직접 코드를 고치고 올릴 수 있어요.
