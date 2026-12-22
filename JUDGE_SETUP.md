# TraceGap – setup and demo guide (for judges)

TraceGap runs inside Jira. After installing, a few Jira settings must be added once,
because apps cannot create fields in team-managed spaces. The **Setup check** at the top
of **Apps > TraceGap** shows what is still missing.

## 1. Install (2 min)
1. Open the install link from the Devpost page and install TraceGap on your Jira site.
2. Create a **team-managed** software space (any template), e.g. "Quality Cases".

## 2. Jira settings (about 10 min, once)
Space settings > **Work types**:
1. **Add work type > Create work type**: `Outsourced defect case`.
2. Open it and drag these fields in (names must match):
   - Description fields: `Symptom` (Dropdown: fracture, low_hardness, rust, coating_peel, mixed_parts, dimension_escape),
     `Defective boxes` (Short text), `Good boxes` (Short text), `Complaint refs` (Short text), `External cause rationale` (Paragraph)
   - Context fields: `Cause batch` (Short text), `Suspect qty` (Number), `Unverified qty` (Number), `Trace rate (%)` (Number)
3. Make sure the **Subtask** and **Due date** fields exist (they do by default).
4. Open **Edit workflow** > **Add rule** > **TraceGap closure check** > transition to **Done** > Update workflow.
   (Optional) add statuses `Analyzing` and `In action` – TraceGap moves the case through them.

## 3. App data (1 min)
Apps > **TraceGap**:
1. Press **Load demo data** (vendor records from 3 outsourced vendors).
2. (Optional) **Task owners by role**: pick users for Sales / Quality / Purchasing.
3. Setup check should show ✓ for everything except the workflow rule (checked by hand).

## 4. Demo (5 min)
1. Create an **Outsourced defect case**: Symptom `fracture`, Defective boxes `BOX-001, BOX-005`, Good boxes `BOX-009`.
2. Attach the 3 demo MES files (download links on the TraceGap page). Wait ~15 s and refresh:
   a TraceGap comment ranks **Heat treatment HT-101** first, with evidence.
3. Open the **TraceGap** panel on the issue > **Confirm HT-101 as root cause**:
   comment + labels, result fields (14,000 suspect pcs, 96.4% trace rate), status moves on.
4. **Create Jira sub-tasks**: one per location, with owner and due date. Copy the vendor email text.
5. Try to move the case to **Done** – Jira blocks it and lists what is missing.
6. Mark the sub-tasks Done, attach a photo to the vendor sub-task, enter confirmed quantities
   (Unknown row: 500) > move to Done: allowed. A **vendor corrective action** issue (30 days) with an
   effectiveness check sub-task (90 days) is created and linked.
7. Create a second fracture case with the same boxes: it is linked to the first one automatically (same batch).
8. Ask the **TraceGap Case Finder** Rovo agent: "Has Daehan Heat Treatment had hardness problems before?"

Error demo: attach `mes_shipments_with_error.csv` – TraceGap comments the row and column to fix.
