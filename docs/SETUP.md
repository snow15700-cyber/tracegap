# Developer setup

This public copy is for review and reproducibility, not a replacement for the team's registered Forge deployment folder. The app ID in manifest.yml is a zero UUID placeholder. Do not deploy it against an existing team app. In an authorized private developer copy, use the app identity registered for that developer/environment. Review the [Forge deployment documentation](https://developer.atlassian.com/platform/forge/) for registration and sharing.

Prerequisites: Node.js 24, npm, existing Forge CLI access for remote development. Check the dependency lockfiles before installing. No package installation is performed simply by extracting the archive.

For local development, after approving installation of the pinned dependencies from the official npm registry:

```sh
npm ci --ignore-scripts --registry=https://registry.npmjs.org/
npm --prefix static/app ci --ignore-scripts --registry=https://registry.npmjs.org/
npm run sample
npm run build:ui
```

In Windows PowerShell use npm.cmd if script execution is restricted. Build output is regenerated locally in static/app/build and is not committed.

Local checks (no Jira login or network calls are required for these tests):

```sh
node scripts/check-demo.js
node scripts/check-rovo.js
node scripts/check-mes-mapping.js
node scripts/check-ui-state.js
node scripts/check-workflow-members.js
node --experimental-test-module-mocks scripts/check-forge-flow.js
```

The latter uses the actual backend modules with in-memory Jira and KVS test doubles. It checks the CAPA closure paths, duplicate prevention and failure handling; it is not a live deployment test.

Uncommitted local credentials, registered app IDs, live site exports, and dependencies must remain private. See [JUDGE_SETUP.md](JUDGE_SETUP.md) for Jira configuration and the reference scenario.
