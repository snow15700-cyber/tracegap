# TraceGap — installation and testing for judges

## 1. Install and prepare a Jira site

Use the Forge installation link in the hackathon submission. A Jira Cloud site administrator is needed for initial Jira configuration. Rovo access is needed for the agent test. No real manufacturing records or team credentials are required.

Create a team-managed Jira software space (e.g. Quality Cases) using Kanban. Add these work types: `Outsourced defect case` and `Vendor corrective action` (both standard work types), and ensure the existing `Subtask` work type is available.

## 2. Add fields to Outsourced defect case

| Field | Type | Purpose |
| --- | --- | --- |
| Symptom | Dropdown | One of fracture, low_hardness, rust, coating_peel, mixed_parts, dimension_escape |
| Defective boxes | Short text | Comma-separated defective BOX identifiers |
| Good boxes | Short text | Comma-separated comparison BOX identifiers |
| Complaint refs | Short text | Optional reference |
| External cause rationale | Paragraph | Optional investigation rationale |
| Cause batch | Short text | Result populated by TraceGap |
| Suspect qty | Number | Result populated by TraceGap |
| Unverified qty | Number | Result populated by TraceGap |
| Trace rate (%) | Number | Result populated by TraceGap |

Use exact names and types. Do not create duplicate fields. Place the input fields in the description area and result fields in the context area or hidden-when-empty section. Summary remains manually entered. Part and customer are not separate Jira input fields in this build.

## 3. Configure workflow and board

For Outsourced defect case, use the following status names and categories. Korean names are included as alternatives recognized by the app; use one name per row.

| English | Korean | Category / board column |
| --- | --- | --- |
| New Intake | 신규 접수 | To Do |
| Action Preparation | 조치 준비 | To Do |
| Action & Verification | 조치·검증 | In Progress |
| Done | 종결 | Done |

Ensure the required transitions are available and that all transitions into Done for the case type include the **TraceGap closure check** validator. Publish the workflow and map the statuses to the indicated board columns. Keep appropriate To Do, In Progress and Done statuses for Vendor corrective action and Subtask. Do not attach the case-specific closure validator to those other work types.

For board usability, show status on cards if available and group by work type when useful. Assign space access directly to participating Jira users. The app's owner selector uses active, directly registered members; use Jira space administration instead of creating users in TraceGap.

## 4. Import vendor records

Open Apps > TraceGap > Import & Validate. Select [vendor_records.csv](../data/sample/vendor_records.csv), review the preview, and apply the import. Inspect Vendor Records and Data Health. The synthetic dataset deliberately includes a quantity warning.

MES files are not uploaded on the global page. Only vendor records are stored through this import. The blank templates are available for reference; sample MES files below are attached to individual cases.

In Settings, review Setup check and select the Quality Cases space under Default action owners. Optionally assign Sales, Quality and Purchasing responsibilities to direct space members; one user may hold multiple roles for testing. Workflow validation must also be checked manually in Jira.

## 5. Reference case

Create an Outsourced defect case with a manually entered summary such as Sample bolt fracture complaint.

- Symptom: fracture
- Defective boxes: BOX-001, BOX-005
- Good boxes: BOX-009

Attach [mes_lots.csv](../data/sample/mes_lots.csv), [mes_outsourcing.csv](../data/sample/mes_outsourcing.csv), and [mes_shipments.csv](../data/sample/mes_shipments.csv) to the case. Open TraceGap. After the event debounce, refresh or click Analyze from issue. If a column is ambiguous or missing, review/correct the mapping; do not guess identifiers.

Expected leading candidate for the reference files: heat treatment batch HT-101. Confirm it and review Impact scope. Expected reference values: 10,000 cause-batch parts, 14,000 potentially affected parts including 4,000 additional checks due to rejoining, 500 unresolved location quantity, initial location trace rate 96.4%.

## 6. Action and closure

Create action subtasks. Attempt to move the original incident to Done before completing them; the workflow validator should block premature closure. Complete subtasks, enter verified quantities for each location, attach sample quarantine evidence to the vendor subtask, and refresh from Jira. Close the case after all checks pass.

After successful closure, check for the linked Vendor corrective action (standard work item; initially in the To Do column if the workflow is mapped correctly) and its Verification subtask. The assignee need not change. Reload and verify no duplicate follow-up work items exist. If a creation warning appears, inspect the known keys and linked issues rather than repeatedly creating follow-up tasks. The final closure fix has local mock integration coverage; an actual site run is required to confirm the behavior in a given environment.

## 7. Rovo

Open TraceGap Case Finder. While working on a case, ask: "What is left before I can close this case?" After cause confirmation, ask: "Draft a corrective action request for the vendor." User approval is needed before recording the draft as a comment.

For history, first close a case, then create another case with a similar vendor, process and symptom and ask "Has this vendor had the same problem before?" Provide the current Jira key if needed. The live agent searches closed Jira cases; the bundled past-case JSON is a synthetic local regression fixture, not a live incident archive.

All data in this guide is synthetic and comes from the original reference set. No real company performance or production-MES connection is implied.
