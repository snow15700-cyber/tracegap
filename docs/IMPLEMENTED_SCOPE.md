# Current scope — final development source snapshot

The release includes the known v3 UI/UX changes and the final CAPA closure patch. The runtime source is the last patch-verified version reported deployed to development. The only export changes are private identifier redaction, generic mock/example identifiers, and replacement documentation.

## Current workflow

- Manually enter the incident summary; use the existing single Symptom field and BOX input fields.
- Upload vendor records with a validation preview. Attach the three MES CSV exports per incident.
- Rank candidates; require explicit human cause confirmation. Trace the impact, display uncertainty and produce action subtasks by location.
- Default owners are selected from directly registered active space members; more than one responsibility may be assigned to the same person.
- Case status progression: New Intake -> Action Preparation -> Action & Verification -> Done.
- Closure requires completed action subtasks, appropriate vendor evidence, quantity verification and unchanged case evidence.
- The original case's Action work items are subtasks. A CAPA is a separate standard Vendor corrective action work item linked to the closed case; Verification is its subtask.
- Follow-up creation is called directly from successful panel closure and from the Jira issue event path, with a durable atomic claim and known-key tracking to avoid duplicate creation. Uncertain partial failure requires reconciliation rather than blind retries.
- Rovo uses the actual case information and closed Jira cases for contextual assistance. It does not replace engineering calculations or human cause confirmation.

## Data and scope boundaries

The existing reference sample is included for local regression tests and judging. It is not an export of the team's Jira site or the newly prepared video scenario. Live Jira fields, board and report settings, permissions, users, app installation, and Forge storage are site-specific; configure them using the judge guide.

No additional input fields, automated case title generation, custom receipt-number system, universal MES connector, AI-based arbitrary schema inference, real company production performance, or additional platform integrations have been added. No future design/specification files are included in this snapshot.

## Verification status

The last CAPA update was reported deployed to development. Local automated checks cover the calculation engine, CSV mapping, Rovo text/data transformations, UI state, workflow and membership, and mocked Jira/KVS backend integration. The final site-level CAPA and Verification run must be confirmed in the demonstration. No production installation success is asserted by this source archive.
