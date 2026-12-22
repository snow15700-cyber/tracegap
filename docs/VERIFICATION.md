# Local export verification

The source tree was checked against the last delivered v3 baseline and CAPA patch hashes. Public-only substitutions remove the actual Forge App ID and generalize sample/mock issue identifiers and one setup message; no analysis or workflow logic was changed for this export.

Local checks run on the exported source:

- Manufacturing reference engine: PASS (including HT-101, 14,000 suspect, 96.4% initial trace rate).
- Rovo regression checks: PASS.
- MES mapping: 10 checks PASS.
- UI state: 18 checks PASS.
- Workflow and membership: 26 checks PASS.
- Mock Jira/KVS backend integration: 22 checks PASS, including successful closure, Jira event path, concurrent duplicate prevention, and partial/uncertain failures.
- Generated synthetic fixture reproducibility: PASS.
- Vite production UI build: PASS (generated assets excluded from the source ZIP).
- Secret/site-identifier pattern scan: no detected private project identifiers or credential patterns; official npm registry host and integrity entries confirmed in both existing lockfiles. Standard third-party npm metadata is retained unchanged.

The checks reused already installed local dependencies and did not install packages, issue remote requests, change Jira, or deploy any app. No new online vulnerability database scan or independent malware/security audit was carried out. Existing package-lock metadata includes a dependency deprecation warning; dependency versions were preserved to avoid late-stage behavior changes. A live site test is separate. The public manifest contains a placeholder App ID; it is not a deployment configuration for the team's registered app.
