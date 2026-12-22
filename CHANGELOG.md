# Changelog

## 2026-12-21 (4) – Rovo wording fixes (after test on demo site)

- Vendor request now says "N earlier case(s) with your process (all symptoms)" so it does not conflict with the past-case answer (same symptom only).
- Agent offers to draft the vendor request itself; next-step text names the real "Create action sub-tasks" button.

## 2026-12-21 (3) – Rovo agent: 3 skills

- **Case status** (`get-case-status`): on a case issue, Rovo explains why a batch is the top candidate, the
  confirmed cause, quantities, trace rate, open sub-tasks (with overdue flags) and what is missing before closing.
- **Past cases** (`search-past-cases`): with no filters on a case issue it searches cases like the current one
  (vendor, process, symptom) and returns the recurrence count, last case, average days to close and affected qty.
  Process names match in English or Korean (heat_treat / Heat treatment / 열처리).
- **Vendor corrective action request** (`draft-vendor-request` + `post-vendor-request`): after the cause is
  confirmed, Rovo shows a request draft (batch, suspect qty, earlier cases, reply date). With the user's
  confirmation it is added as a comment on the vendor sub-task (or the case issue).
- Numbers are always computed by the app (`src/engine/rovotext.js`); `npm run check:rovo` checks them.

## 2026-12-21 (2) – Screen redesign

- **Issue panel** – summary cards at the top (cause, suspect total + trace rate, unverified now vs. initially
  unknown, case status) and 3 tabs: **Cause analysis** (candidate comparison table with expandable reasons),
  **Impact scope** (where the parts are now as a bar chart, LOT-only check vs. TraceGap, batch path graph),
  **Actions & closure** (verified-quantity progress, action table, closure conditions, **Close case** button).
- **TraceGap page** – Cases section with summary cards (Open / Awaiting cause / Actions in progress /
  Ready to close) that filter the table; stage, actions done, owner columns.
- Work item names start with `[Action]`, `[CAPA]`, `[Verification]`. The CAPA item uses the work type
  "Vendor corrective action" when it exists.
- Fixes: due date showed "undefinedd"; confirm buttons stay disabled on a closed case or after sub-tasks exist;
  ranking explained under the candidate table.

## 2026-12-21 – Jira-native workflow (plan v3) + review fixes

TraceGap now does the calculation, and Jira does the recording, assignment, notification and blocking.

### New
- **Case work type input** – reads `Symptom`, `Defective boxes`, `Good boxes`, `Complaint refs`,
  `External cause rationale` from the issue, and the 3 MES CSV files **attached to the case issue**
  (lots, outsourcing, shipments). Vendor records stay on the shared TraceGap page.
- **Automatic analysis** (`trigger`: issue created/updated) – checks the MES files (row-level errors),
  ranks cause batches, and keeps **one** TraceGap status comment up to date. 8 s debounce.
  Moves the issue to an "Analyzing" status if one exists.
- **Confirm root cause** – comment with @mention of who confirmed, labels `tracegap`, `cause-<batch>`,
  `vendor-<name>`; writes `Cause batch`, `Suspect qty`, `Unverified qty`, `Trace rate (%)` fields; moves to "In action".
- **Action sub-tasks** – one per location, with **assignee by role** (Sales / Quality / Purchasing, set on the
  TraceGap page) and **due date** (1–3 days). Vendor sub-task includes a ready-to-send vendor email (copy button).
- **Closure validator** (`jira:workflowValidator`, team-managed + company-managed) – reads real Jira sub-task
  status and vendor evidence attachments; blocks Done until all are complete, quantities verified,
  and the root cause is confirmed.
- **Vendor corrective action** – when a case is closed, a 30-day CAPA issue (Purchasing) and a 90-day
  "verify next 3 lots" sub-task (Quality) are created and linked.
- **Same-batch linking** – cases with the same cause batch are linked ("relates to") with a comment.
- **Issue context summary** (`jira:issueContext`) – status lozenge + one-glance numbers on the right side.
- **Cases dashboard** on the TraceGap page (JQL `labels = tracegap`) + "Open in Jira search".
- **Setup check** on the TraceGap page – shows missing work type / fields / data after a fresh install.
  Demo MES files downloadable from the page. Judge guide: `docs/JUDGE_SETUP.md`.
- **Rovo** – the Case Finder action now searches **real closed TraceGap cases** on the site (JQL) first;
  bundled sample history is labelled `DEMO-xxx`.

### Changed
- Panel "Done" checkbox removed: done = Jira sub-task status, evidence = attachment on the vendor sub-task.
- MES upload removed from the shared page (attach per case instead).
- Re-confirming the same cause keeps existing sub-tasks; changing the cause after sub-tasks exist is blocked.
- Sub-task creation is idempotent (no duplicates on double click).
- Field or MES changes after confirmation → warning comment + panel banner (confirmed cause is not overwritten).
- All UI colors use Atlassian design tokens (dark mode).
- New scope: `read:jira-user` (role owner picker).

### Tests
`npm run check` – plan v4 numbers, closure rules, owner/due dates, vendor email, field parsing, MES file checks.
