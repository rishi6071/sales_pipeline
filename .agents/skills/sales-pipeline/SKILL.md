---
name: sales-pipeline
description: Make targeted changes to this React sales pipeline, including deal filters, selection, stage moves, save recovery, and the simulator.
---

# Sales Pipeline

Start with the file that owns the requested behavior. Change adjacent files only when the behavior crosses a boundary.

- Deal fields, seed data, filters, and sort rules → `src/pipeline/deals.js`
- View state, pagination, selection, and shortcuts → `src/App.jsx`
- Table, move dialog, simulator controls, and styling → `src/components/` and `src/index.css`
- Pending saves, retry, undo, and queued edits → `src/pipeline/usePipeline.js`
- Latency, failures, batch processing, and revision checks → `src/pipeline/api.js`

Keep selection keyed by deal ID across pages. Filter the full dataset before paging. Preserve the per-deal revision check for moves and undo, and keep teammate edits queued until applied. Use `npm test` for data or save behavior and `npm run lint` and `npm run build` for UI changes. See `README.md` for behavior and `docs/sales-pipeline-architecture.excalidraw` for the architecture and Deal entity.
