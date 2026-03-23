# Multi-View Project Tracker

A React + TypeScript + Vite frontend for project tracking with three synchronized views over one shared dataset:

- Kanban board with custom pointer-driven drag-and-drop
- Virtualized sortable list view
- Timeline / Gantt-style month view
- Live collaboration indicators and URL-synced filters

## Setup

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
```

## State Management Decision

I used React Context-free `useReducer` style state management in the app shell because the task centers on one shared in-memory dataset that needs to stay perfectly synchronized across three views. A reducer keeps the task list, filter state, active view, and sort model in one predictable state transition layer without adding external dependencies. That made drag-and-drop updates, inline list edits, and URL-driven restores easier to reason about because every user action maps to a small reducer action.

## Virtual Scrolling Approach

The list view uses fixed-height rows and computes a visible window from `scrollTop / rowHeight`. It renders only the currently visible slice plus a buffer of five rows above and below. A full-height spacer preserves the correct scrollbar size, while the visible slice is translated vertically into place. This keeps scroll position accurate with 500+ tasks while avoiding large DOM output and flicker.

## Drag-and-Drop Approach

The Kanban drag-and-drop is built from scratch with pointer events. On pointer down, the card rect is captured, the source slot is replaced with a same-height placeholder, and a floating overlay card follows the pointer. Drop targets are detected with `elementsFromPoint()` against columns marked with `data-drop-status`. If the pointer is released outside a valid column, the overlay animates back to the captured origin so the card snaps home without layout shift.

## Lighthouse

Build output is verified locally. A Lighthouse screenshot was not captured in this sandboxed environment, so add it after running an audit in Chrome on the deployed app.

## Explanation Field

The hardest UI problem was making the Kanban drag feel custom without breaking the board layout. I solved that by separating the dragged card from the document flow entirely. The original card’s slot is replaced with a placeholder that copies its measured height, so the source column never collapses or causes neighboring cards to jump. Meanwhile, a fixed-position overlay card follows the pointer and uses `elementsFromPoint()` to detect which column is currently active. That let the board show subtle drop-zone feedback while still keeping the interaction library-free and touch-friendly.

The placeholder itself is what prevents layout shift. Because the source column keeps the same vertical footprint during drag, the board remains stable even when cards are moved across independently scrolling columns. If the user drops outside a valid zone, the overlay transitions back to the original rect for a smooth snap-back instead of an abrupt reset.

With more time, I would refactor the current single-file view composition into smaller feature modules and add a lightweight animation layer for presence transitions between cards so the collaboration simulation feels even more alive.
