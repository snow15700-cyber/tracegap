# Notes for AI coding assistants

Demo site: one-atlas-z0z9y.atlassian.net (Forge demo site with Rovo). Read `docs/HANDOFF.md` first (Korean, current status + Jira setup + remaining work). Plans: `docs/plan/`.

## Project
TraceGap: Atlassian Forge app for Jira (Codegeist 2026, deadline 2026-12-22 12:00 PT).
Finds the outsourced batch (heat treat / plating / sorting) behind a bolt defect, computes impact scope
(where suspect parts are, how many), creates action sub-tasks, and blocks closing the case until all are verified.

## Stack and layout
- Forge, runtime nodejs24.x, ES modules. Storage: Forge KVS (`@forge/kvs`), see `src/storage.js`.
- One Vite + React Custom UI in `static/app` serves several modules; `main.jsx` picks the view by moduleKey
  (issue panel `IssuePanel.jsx`, global page `GlobalPage.jsx`, issue context `ContextSummary.jsx`).
- Custom UI CSP: no inline styles. Use CSS classes in `styles.css` with Atlassian `--ds-*` tokens (dark mode).
- `src/engine/`: pure JS, no Jira calls (trace, cause ranking, closure check, CSV parsing/validation, case input).
- `src/jira.js`: Jira REST helpers (sub-tasks, comments, labels, transitions, field writes, links).
- `src/analyze.js` + `src/trigger.js`: issue created/updated trigger, debounced 8 s via KVS, one status comment edited in place.
- `src/followup.js`: on Done, creates vendor corrective-action Task (30 d) + verification sub-task (90 d).
- `src/validator.js`: jira:workflowValidator (Preview). `src/rovo.js`: Rovo action search-past-cases.
- `src/context.js` / `ContextSummary.jsx`: old jira:issueContext summary; the module was removed from manifest in update15 (files kept).
- Rovo: `src/rovo.js` actions get-case-status, search-past-cases, draft-vendor-request, post-vendor-request; text and numbers in `src/engine/rovotext.js` (`npm run check:rovo`).
- Issue panel shows only on work type "Outsourced defect case" (displayConditions). Global page = 4 tabs: Data Health, Import & Validate, Vendor Records, Settings.
- `src/engine/merge.js`: vendor-record upload merges into stored records (key = vendor+process+in_lot+in_sub_batch+out_batch+out_basket+sent_to); `VendorRecords.jsx` lists them.
- Issue panel = summary cards + 3 tabs; `closeCase` resolver transitions as the user. Work item prefixes `[Action]`, `[CAPA]`, `[Verification]`.
- `CHANGELOG.md` = change history; `docs/JUDGE_SETUP.md` = English install guide for judges.
- `manifest.yml` handlers must match exports in `src/index.js`. `app.id` is the team's real registered app; do not change it.

## Conventions
- Jira fields are found BY NAME (English or Korean regexes in `src/engine/caseinput.js` and `src/jira.js`), not by field id.
  Case work type matches /outsourced defect|외주 불량/. Status transitions matched by name (/분석|analy/, /조치|진행/).
- MES data (3 CSVs: lots, outsourcing, shipments) must be attached to each case issue; detected by header row.
  Vendor records are uploaded on the global page.
- Labels: `tracegap`, `cause-<batch>`, `vendor-<name>`, `tracegap-capa`.
- Sample data in `data/sample/`; after editing run `npm run sample` (regenerates `src/generated/sample-data.js`).

## Commands
- `npm run setup` (first time), `npm run check` (engine regression vs plan numbers; must print "기획서 4장 숫자와 모두 일치"),
  `npm run build:ui` before `forge deploy`. Add `forge install --upgrade` when scopes change.
- Manifest validation without login: `@forge/manifest` validate (forge lint needs login).
- Teammates use Windows PowerShell: write `npm.cmd` / `forge.cmd` in instructions.

## Working with the team
- Both team members are non-CS. Explain in plain Korean, click-by-click, no dev jargon.
- Never commit tokens or `.env`. Feature freeze from 12/21: bug fixes only.
