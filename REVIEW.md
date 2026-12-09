# Code review: approved functions

arsalan reviews the app code function by function. For each batch, Claude posts the code with detailed plain-language comments and the feature it adds. arsalan approves it or asks for a change. Only approved code (with its comments) goes into the app.

Status: ✅ approved · ✏️ approved with changes · ⏳ waiting for review

## site/builder/builder.js

| Batch | Lines | Functions | Feature | Status |
|---|---|---|---|---|
| 1 | 5–12 | `$`, `esc`, `uid`, `clamp`, `cap`, `coarse`, `TAP`, `KEY` | Small helper tools the whole builder uses | ✅ Dec 9 |
| 2 | 36–45 | `state`, `sel`, `undoStack`, `justAdded`, `scrById`, `cur`, `home`, `findSec`, `emptySec`, `blankScreen` | Holds your app while you build; finds pages and boxes | ✏️ Dec 9, could be changed |

## Notes for later (not built yet)

- **Batch 1, `TAP`:** arsalan: the tap tips ("Tap here and tell me what goes in it…") could look better and feel more human. Make them more aesthetic and friendly.
- **Batch 2, app memory:** arsalan approved but said it could be changed (no specifics yet). Seen while checking: a new box's blue tool bar sits on top of the box and almost hides it.
