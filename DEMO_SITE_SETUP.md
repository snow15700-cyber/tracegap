# 새 사이트(one-atlas-z0z9y)로 옮기기: 설정 순서

예상 시간: 약 1시간. 기존 사이트(tracegapdev)는 그대로 두고, 새 사이트에서 아래를 한 번씩 해요.
옮기는 건 "설정"뿐이에요. 이슈는 옮기지 않고 새로 만들어요. 업체 기록은 버튼 하나로 채워져요.

화면 이름 참고: 프로젝트 = **스페이스**, 이슈 = **작업 항목**, 이슈 유형 = **작업 유형**

---

## 1단계. 스페이스 만들기 (5분)

1. 새 사이트에서 Jira를 열어요.
2. 왼쪽 메뉴 **스페이스** 옆 **+** (또는 **스페이스 만들기**)를 눌러요.
3. 템플릿은 **스크럼** 또는 **칸반** 아무거나 골라요.
4. 종류를 묻는다면 **팀 관리형**을 골라요.
5. 이름: `Quality Cases`, 키: `QC` → 만들기.

## 2단계. 작업 유형 만들기 (5분)

1. 새 스페이스에서 **스페이스 설정** → **작업 유형**으로 가요.
2. **작업 유형 추가** → 이름 `Outsourced defect case` → 만들기.
3. 목록에 **하위 작업**(Subtask)이 있는지 확인해요. 없으면 같은 방법으로 추가해요.

## 3단계. 필드 9개 넣기 (20분)

2단계에서 만든 `Outsourced defect case`를 열고, 오른쪽 필드 목록에서 끌어다 놓아요. **이름이 아래와 똑같아야** 해요.

설명 필드 (사람이 입력):

| 필드 이름 | 종류 | 값 |
|---|---|---|
| `Symptom` | 드롭다운 | fracture, low_hardness, rust, coating_peel, mixed_parts, dimension_escape |
| `Defective boxes` | 짧은 텍스트 | |
| `Good boxes` | 짧은 텍스트 | |
| `Complaint refs` | 짧은 텍스트 | |
| `External cause rationale` | 단락 | |

컨텍스트 필드 (앱이 채움):

| 필드 이름 | 종류 |
|---|---|
| `Cause batch` | 짧은 텍스트 |
| `Suspect qty` | 숫자 |
| `Unverified qty` | 숫자 |
| `Trace rate (%)` | 숫자 |

다 넣었으면 **변경 사항 저장**을 눌러요.

## 4단계. 워크플로 (10분)

1. 스페이스 설정 → 작업 유형 → `Outsourced defect case` → **워크플로 편집**.
2. 단계 추가: `분석 중`, `조치 중` (기존 사이트와 같은 이름).
3. **완료**로 가는 화살표를 누르고 → **규칙 추가** → **TraceGap closure check** → 추가.
4. **워크플로 업데이트**를 눌러요.

## 5단계. TraceGap 설정 (5분)

1. 위쪽 메뉴 **앱** → **TraceGap**.
2. **Load demo data**를 눌러요. (업체 기록 샘플이 들어가요)
3. **Task owners by role**에서 영업·품질·구매 담당자를 골라요. (혼자면 모두 나로)
4. 같은 화면의 **Setup check**가 모두 ✓인지 봐요. (워크플로 규칙은 직접 확인)
5. 같은 화면에서 **시연용 MES 파일 3개**를 내려받아 두어요.

## 6단계. 사건 하나 끝까지 돌려 보기 (15분)

1. **+ 만들기** → 작업 유형 `Outsourced defect case`
   - Symptom: fracture / Defective boxes: `BOX-001, BOX-005` / Good boxes: `BOX-009`
2. 만든 이슈에 MES 파일 3개를 첨부 → 15초 뒤 새로고침 → TraceGap 댓글에 HT-101이 1순위로 나오면 성공.
3. TraceGap 패널 → **Confirm HT-101** → **Create sub-tasks**.
4. Rovo 버튼 → TraceGap Case Finder → 질문 4개 (update12_rovo_guide.md 4장).
5. (선택) 하위 작업을 모두 완료하고 사건을 종결해 두면, 다음 사건에서 Rovo가 이 사건을 "실제 과거 사건"으로 보여 줘요.

막히는 단계가 있으면 그 화면을 캡처해서 보내 주세요.
