# Release notes

## Final development source snapshot — 2026-12-23

- Preserves the existing issue input fields and manually authored case title.
- Vendor-record validation preview and explicit import; case-specific MES CSV recognition, mapping review and validation.
- Consolidated TraceGap pages and issue-panel workflow, status mapping, member-scoped default owners, and verified closure logic.
- Case-specific Rovo agent actions and search of closed Jira cases.
- Final CAPA fix: immediate follow-up attempt after successful panel closure, early Jira event processing, durable per-case claim, and persistent verified creation keys; no assignee change is required to trigger creation. The CAPA is linked to the case and has an effectiveness verification subtask.
- Public-source export: placeholder Forge App ID, generic explanation/mock keys, updated README and judge setup. No live data, actual site configuration, secrets, dependency folders, build output, or deferred design documents.
