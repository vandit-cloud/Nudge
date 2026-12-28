# What is new in Nudge

Newest first. To update, stop Nudge, then run `git pull` and `npm ci` in the `tool` folder.

## 28 December 2026

**Moving and selecting**

- Drag elements, tables and table columns to move them. Drop on the middle of something to swap the two.
- Shift + click to select several, then style, resize, move, hide or delete them together.
- A card or button that is one big link moves as a whole.
- Several drags are combined into the fewest moves with the same result, so the prompt is clearer.

**Safer changes**

- **Type check:** after each AI change, Nudge looks for code that broke anywhere in the project and lists only new problems. It needs a TypeScript project.
- **Recover:** a button at the bottom of the panel lists every change applied to your real project and rolls back the newest. The address printed at the start works even if your app does not open.
- The AI reads only the files named in the prompt, unless a change depends on another one. Then it says which file it opened and why.
- After a move or delete, the AI also removes wrappers left empty and corrects comments that are no longer true.

**Clearer panel**

- A moving bar and a timer show when the AI is working or the code is being checked.
- Messages can be closed with a cross.
- Boxes without a name are shown with their first words, such as `<div> with "Received by"`.

**Faster**

- Nudge remembers your source files and reads one again only when it changes, instead of all of them at every page load.

**Fixed**

- **Send to AI** right after choosing another AI or model could still use the old one.

**Guides**

- [How to set up Nudge with your project](docs/SETUP.md), and [what to do before using the beta](README.md#before-you-use-the-beta).

## 27 December 2026

First public version: click, resize, type on the page, colours and style, hide and delete, shared components, Send to AI, review, apply, roll back and history.
