# TraceGap

**Traceable LOT numbers do not always mean every affected product can be identified.**

TraceGap is a Jira-integrated Atlassian Forge prototype for handling defects in outsourced fastener manufacturing. It connects vendor records and case-specific MES CSV exports, ranks root-cause candidates, traces the impact scope, and converts findings into accountable actions and follow-up work.

## Current implementation

- Vendor CSV preview, validation, import, record lookup, and quantity/link warnings.
- Three case-specific MES CSV attachments (manufacturing lots, outsourcing, shipments), supported header recognition, and user-reviewed mapping.
- Deterministic root-cause ranking with evidence and human confirmation.
- Impact quantities, locations, batch connections, and explicit traceability uncertainty.
- Jira action subtasks, due dates, directly registered space-member selection for default role owners, and closure validation against completed actions, vendor evidence, and verified quantities.
- Linked Vendor corrective action (CAPA) after successful closure, with an effectiveness verification subtask and safeguards against duplicate creation.
- Links between related cases sharing the same confirmed vendor, process and batch.
- Rovo Case Finder: current case status, search of closed Jira cases, corrective-action request drafting, and recording approved requests as Jira comments.

## Evaluate the original synthetic reference dataset

| Metric | Single-LOT approach | TraceGap |
| --- | ---: | ---: |
| Cause-batch product identification coverage | 60% | 100% |
| Cause-batch products identified | 6,000 | 10,000 |
| Cause-batch products missed | 4,000 | 0 |

The reference engine test identifies 14,000 potentially affected parts requiring verification, including 4,000 additional parts due to batch merging. 13,500 parts have accounted-for locations and 500 have unresolved locations (96.4% initial location traceability). These are two different metrics: cause-batch coverage is not the same as physical location traceability.

All results are from synthetic data, not measured industrial outcomes.

## Quick links

- [Judge installation and testing guide](docs/JUDGE_SETUP.md)
- [Developer setup and local tests](docs/SETUP.md)
- [Implementation and release scope](docs/IMPLEMENTED_SCOPE.md)
- [Release notes](CHANGELOG.md)

## Repository map

| Path | Contents |
| --- | --- |
| src/engine/ | Pure JavaScript manufacturing analysis and validation |
| src/ | Forge handlers, Jira integration, storage, CAPA and Rovo actions |
| static/app/ | React/Vite Custom UI source and blank CSV templates |
| data/sample/ | Original synthetic reference data |
| data/templates/ | Blank vendor and MES templates |
| data/test/ | Synthetic malformed data for validation testing |
| scripts/ | Local test and sample-generation scripts |
| manifest.yml | Forge module configuration with a public placeholder App ID |

The public source archive intentionally does not contain a real App ID, site URL, account details, credentials, live Jira/Forge storage, dependency directories, or generated UI bundles. The judge installation link is provided separately in the submission.

This is a source snapshot of the last development deployment reported by the team, with public-only anonymization and updated documentation. It does not represent a live export of the Jira site. The final CAPA change passed local integration tests; site-level confirmation of the final patch is separate.
