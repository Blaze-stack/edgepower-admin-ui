# EdgePower Admin UI

A deployable web console for an EdgePower coordinator API. It gives operators one focused place to configure the coordinator URL, check health, inspect nodes, create allowlisted jobs, poll job status, and review audit events.

The UI is intentionally client-only: no telemetry, no tracking pixels, no bundled secrets, and no arbitrary shell command entry. All coordinator fetches use the URL entered by the operator in the app.

## Features

- Coordinator URL setting persisted in browser local storage.
- Dashboard summary for coordinator health, online nodes, active jobs, failed jobs, and loaded audit events.
- Nodes table with status, capacity, and last-seen data.
- Allowlisted job creator for `echo`, `sha256`, `sleep`, and `checksum`.
- Jobs table with status filtering, selected job detail, and explicit status polling.
- Audit events table and recent activity panel.
- Small API client and data-formatting tests using Node's built-in test runner.

## Quickstart

```bash
npm install
npm run dev
```

Open the printed Vite URL, then set the coordinator URL in the left sidebar. The default is `http://localhost:8787`.

## Production Build

```bash
npm run build
npm run preview
```

The static production output is written to `dist/` and can be deployed to any static host. The app does not require server-side rendering.

## Verification

```bash
npm run syntax
npm test
npm run build
```

or run the full local gate:

```bash
npm run verify
```

## Coordinator API Assumptions

The app expects JSON endpoints with broadly conventional shapes:

| Purpose | Method | Path | Expected response |
| --- | --- | --- | --- |
| Health | `GET` | `/health` | `{ "status": "healthy" }` or similar |
| Nodes | `GET` | `/nodes` | array, `{ "nodes": [...] }`, `{ "items": [...] }`, or `{ "data": [...] }` |
| Jobs | `GET` | `/jobs` | array, `{ "jobs": [...] }`, `{ "items": [...] }`, or `{ "data": [...] }` |
| Job detail | `GET` | `/jobs/:id` | job object |
| Create job | `POST` | `/jobs` | created job object |
| Events | `GET` | `/events` | array, `{ "events": [...] }`, `{ "items": [...] }`, or `{ "data": [...] }` |

Create-job payloads are structured and allowlisted:

```json
{
  "kind": "echo",
  "targetNode": "optional-node-id",
  "args": {
    "message": "hello"
  }
}
```

Supported `kind` values are `echo`, `sha256`, `sleep`, and `checksum`. `sleep` is constrained to 1-300 seconds in the UI.

## Demo Notes

This repository does not include a mock coordinator server. To demo against sample data, run any API service that serves the endpoints above and point the sidebar URL at it. The app will show coordinator errors in an on-screen status toast without sending data anywhere else.

## Security Notes

- No analytics or telemetry libraries are installed.
- No credentials are stored beyond the user-entered coordinator base URL in local storage.
- The job form does not expose arbitrary command execution.
- Coordinator URLs must use `http://` or `https://`.
