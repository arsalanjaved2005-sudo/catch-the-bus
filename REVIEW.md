# Code review: approved functions

arsalan reviews the app code function by function. For each batch, Claude posts the code with detailed plain-language comments and the feature it adds. arsalan approves it or asks for a change. Only approved code (with its comments) goes into the app.

Status: ✅ approved · ✏️ approved with changes · ⏳ waiting for review

## site/builder/builder.js

| Batch | Lines | Functions | Feature | Status |
|---|---|---|---|---|
| 1 | 5–12 | `$`, `esc`, `uid`, `clamp`, `cap`, `coarse`, `TAP`, `KEY` | Small helper tools the whole builder uses | ✅ Dec 9 |
| 2 | 36–45 | `state`, `sel`, `undoStack`, `justAdded`, `scrById`, `cur`, `home`, `findSec`, `emptySec`, `blankScreen` | Holds your app while you build; finds pages and boxes | ✏️ Dec 9, could be changed |
| 3 | 47–63 | `save`, `allApps`, `recentApps` | Your app saves itself; your apps show under "Keep building" | ✅ Dec 9 |
| 4 | 64–72 | `checkpoint`, `undo` | Undo button, Ctrl/Cmd+Z and "undo" take back the last change | ✅ Dec 9 |
| 5 | 76–102 | `Live`, `normRoute`, `DOWNTOWN`, `meters`, `distText`, `textOn` | Live King County Metro buses for lists, counts and maps | ✅ Dec 10 |

## site/builder/custom.js

| Batch | Functions | Feature | Status |
|---|---|---|---|
| PR 35 | sandbox pick mode (`pick`, `show`, `path` and their listeners), `inst.picked(d)`, `partName`, the 🎯 "part" bar button, picked part added in `Custom.make` | Change one part of an AI-made box (builder only, not shared apps) | ✅ Dec 10, merged |

## Notes for later (not built yet)

- **Batch 1, `TAP`:** arsalan: the tap tips ("Tap here and tell me what goes in it…") could look better and feel more human. Make them more aesthetic and friendly.
- **Batch 2, app memory:** arsalan approved but said it could be changed (no specifics yet). Seen while checking: a new box's blue tool bar sits on top of the box and almost hides it.
- **Batch 3, app size (to fix):** browser storage is about 5 MB per website, shared by all apps (they're saved together under one key). Photos (~150–300 KB each) fill it after ~15–30; then no app saves. Fix options, best first: keep photos in IndexedDB (hundreds of MB, ~1 day); shrink photos to ~700 px (one line); show a "space used" bar.
- **Batch 5, live buses:** Seattle only. Decided Dec 10: add Transit's worldwide API (key requested; goes in GitHub secret TRANSIT_API_KEY). Seen in test: distances measured from downtown when location isn't asked; "3 min ago" overlaps the expand icon.
