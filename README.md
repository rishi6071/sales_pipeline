# Sales Pipeline

A React workspace for a team of 20 managing 50,000 sales deals. Each deal can move through New Lead, Contacted, Demo Done, Proposal Sent, Negotiation, Won, or Lost.

## Run locally

Use Node.js 24 and npm. From the repository root, install dependencies and start the dev server with one command.

```sh
npm ci && npm run dev
```

Open the localhost address Vite prints. After installation, use `npm run dev` on its own. Run `npm test`, `npm run lint`, and `npm run build` to verify the app.

## Product decisions

The assignment asks for a single screen where salespeople can work through a large pipeline, move one deal or thousands, recover when saves fail, and stay aware of teammates’ edits. All actions need to be usable by keyboard. The backend and network behavior are simulated in the app.

- **Table with stage filters.** A table makes it easy to scan owners, amounts, activity, and save states while selecting many rows. A board makes stages more prominent, but would make cross-stage selection and dense scanning harder with 10,000 deals in one column. The stage cards keep pipeline counts visible in the table layout.
- **Find work for today.** Today’s focus covers open deals that are due or overdue. My deals, Stale, and Closing this week answer different questions. The owner and stage filters combine with these views. The Why now column shows the reason to act, and the sort menu lets users put due, high-value, or inactive deals first.
- **Explicit selection scope.** The header checkbox covers the current page. Select all matching covers the full filtered result. Selection survives page and sort changes because it uses deal IDs. A change to a filter clears selection. The move dialog shows the destination and actual number of deals changing, including for Mark Lost.
- **Accessible controls.** The table uses native checkboxes and buttons, the stage picker is a native modal dialog, and the keyboard panel lists shortcuts. When a row checkbox is focused, use J/K or the arrow keys to move, Space to select, and Shift + J/K to extend selection.

## What happens when something goes wrong

The browser maintains a displayed snapshot and an in-memory mock API with the authoritative records. A save shows the requested stage as pending while the deal remains in its existing filter position. If it succeeds, the app updates the snapshot. If it fails, clearing the pending stage reveals the previous confirmed stage. The result panel reports failures, and Retry sends only failed or offline changes. A bulk move can partially succeed. Successful deals stay saved, and one failed deal does not undo others.

Each deal has a revision number. A move sends the revision visible when the move dialog opened. If a teammate has edited that deal in the meantime, the API keeps the newer version and returns a conflict. The user sees the latest stage and can decide whether to move it again. The app queues background changes by ID and applies them on request, so the rows stay in place while a salesperson works. Applying queued changes clears the selection to prevent a bulk move from using a changed filter result.

Undo creates a new move to the previous stage using the revision returned by the successful save. A teammate edit after the save takes precedence over Undo. A new move replaces the previous job report and undo history. The simulator defaults to 300–1,500 ms latency and a 10% failure rate, with controls for latency, failure rate, offline mode, and manual or timed teammate edits.

## How the code is organized

| File | Responsibility |
| --- | --- |
| `src/pipeline/deals.js` | Builds the dataset and owns filtering, sorting, counts, and revision-aware merging. |
| `src/pipeline/api.js` | Simulates saves and teammates’ edits. Applies revision checks and returns one outcome per deal. |
| `src/pipeline/usePipeline.js` | Keeps the UI snapshot, pending moves, queued updates, retries, progress, and undo in sync. |
| `src/App.jsx` | Owns view filters, selection, pagination, shortcuts, and move confirmation. |
| `src/components/` | Table, stage-move dialog, and simulator controls. |
| `tests/pipeline.test.js` | Deterministic tests for search, partial saves, stale writes, undo, offline recovery, and large jobs. |

## Scale and trade-offs

Only 50 rows are rendered per page. Filter and sort results are memoized, and the search value is deferred so typing can stay responsive when a search runs. The mock API processes bulk operations in batches of 500 and yields between batches. An in-progress operation is guarded against duplicate submission.

The simulator lives in one browser tab. Reloading restores its seed data. With more time I would add a durable data service with cursor pagination, server-backed operation IDs for retry after a lost response, and persistent job history. I would also measure keyboard and scrolling performance on lower-end devices and automate the browser workflows alongside the existing data and API tests.

## Demo sequence

1. **0:00–0:30** Show the 50,000-deal dataset, stage counts, Today’s focus, and a search for Acme Corp.
2. **0:30–1:10** Set failure rate to 100%. Move Acme to Won and show the failed save. Set failures to 0%, retry, then undo.
3. **1:10–1:45** Simulate a teammate edit while viewing Acme. Show the row staying in its current stage until Apply updates. Explain that a revision check also protects an in-flight save.
4. **1:45–2:25** Clear the search, choose Contacted, select all 10,000 matching deals, confirm Mark Lost, and undo the batch. Show the keyboard controls along the way.
