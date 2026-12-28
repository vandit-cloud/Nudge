# Nudge

**Change your React app by clicking on it. Nudge writes the prompt.**

Small visual changes often need a long prompt: which table, which column, which file, what not to touch. With Nudge you point at the thing, drag it or right-click it, and get a short, exact prompt with the file and line already filled in. Send it to an AI from the same panel, check the result, and apply it to your project when you are happy.

Nudge works on a copy of your project. Your real files change only when you confirm the exact lines.

> **Beta.** Tested on Windows 11 with Node 24 and Chrome. Read [Before you use the beta](#before-you-use-the-beta) and the [limits](#limits) first.
>
> **Free to use, including at work.** Selling it, changing it or sharing copies is not allowed. See [Licence](#licence).

![Two changes made by dragging and right-clicking, ready to send](docs/changes.png)

The two changes above become this prompt:

```text
Make only these changes. Leave everything else as it is.

1. Table "Items" -> column 3 "Price" -> width -> 155px (was 95px)
   where: src/ItemsTable.tsx:6 (column list, drawn at line 15) | apply to: this column
2. Table "Items" -> column 2 "Description" -> looks -> italic
   where: src/ItemsTable.tsx:5 (column list, drawn at line 15) | apply to: this column
```

**New here?** Follow the [setup guide](docs/SETUP.md). **Coming back?** See [what is new](CHANGELOG.md).

## Contents

- [Before you use the beta](#before-you-use-the-beta)
- [Features](#features)
- [Install](#install)
- [Walkthrough](#walkthrough)
- [Ways to use it](#ways-to-use-it)
- [Connect an AI](#connect-an-ai)
- [Safety and privacy](#safety-and-privacy)
- [Limits](#limits)
- [Development](#development)
- [Licence](#licence)

## Before you use the beta

Nudge is unfinished software made by one person. It can have bugs, and the AI can make mistakes. To stay safe:

- **Commit your work first**, or make a backup. Then you can always go back, even if Nudge cannot.
- **Use test data.** Never connect the copy to a live database or live services.
- **Read every line** in **Code changes** before **Keep**, and again before **Apply**.
- **Check the result** in your real project before you commit, push or deploy. For a shared page, such as a print layout, look at several records, because the change affects them all.
- **Roll back before editing further.** Roll back works only while the files are exactly as Apply left them. After that, use Git.
- **Try it on something small first**, not on an urgent change to a live site.

Nudge comes as is, without any warranty. The [LICENSE](LICENSE) has the exact terms.

## Features

- **Click to select.** Table cells select their whole column.
- **Drag to move.** Drop something on the middle of another to swap them, or near its edge to place it before or after. Table columns move inside their table.
- **Select several** with Shift + click, then style, resize, move, hide or delete them together.
- **Drag an edge to resize**, or type an exact size.
- **Right-click menu** to change text, set colours and style, describe a look, hide or delete.
- **Colours and style:** background, text and border colours, text size and weight, rounded corners and spacing. Your project's own colours come first and are sent by name.
- **Type on the page.** Double-click a title, button or column heading. Text boxes let you change their hint, and the menu also changes their label.
- **History** of every prompt you sent or copied, with the AI's answer, the code changes and whether you kept them.
- **Shared components.** Change only this one, or every place that uses it.
- **Folds away.** Drag the panel aside, or fold it to its title bar.
- **Live preview** of sizes, colours, text, hiding and deleting before any code changes.
- **Send to AI** with Claude Code or your own API key, or copy the prompt into any other tool.
- **Review** the result and the code changes, then keep or undo them.
- **Warning** when the AI changes a file outside your selection, or when a type check finds new problems anywhere in the project.
- **Apply and roll back** on your real project, with the old files saved first. **Recover** lists every applied change.

## Install

> Starting a project in Nudge installs its packages and runs its code, as `npm run dev` does. Use it only with projects you trust.

You need:

- [Node.js](https://nodejs.org) 24
- [Git](https://git-scm.com)
- A React project that uses **Vite**, or **Next.js with Turbopack**
- Optional: [Claude Code](https://claude.com/claude-code), signed in, or an API key from another AI company

```sh
git clone https://github.com/vandit-cloud/Nudge.git
cd Nudge/tool
npm ci
```

Try the sample shop:

```sh
npm run demo
```

Then use your own project. The [setup guide](docs/SETUP.md) explains test settings, databases, signing in and what to do when something fails.

```sh
node start.js "path/to/your-project"
```

Open the address it prints. The first start takes longer, because packages are installed in the copy.

To get a `nudge` command that works from any folder, run `npm link` once inside `tool`. Then use `nudge "path/to/your-project"`.

| Option | What it does |
|---|---|
| `--env <file>` | Gives the copy its own settings file. Use test settings, not live ones. |
| `--model <name>` | Starts with this Claude Code model: `sonnet`, `opus` or `haiku`. |

If the app is in a folder of its own, such as `frontend`, point Nudge at that folder. If it uses a database, start a test one and put its address in the `--env` file.

If your project has a `.env` file, Nudge does **not** copy it, because it may point to live data. Pass a safe one with `--env`.

## Walkthrough

### 1. Point at something

Click an element to select it, then drag its edge to resize it. Right-click for everything else. For a shared component, choose whether the change applies to only this one or to every place that uses it.

To move something, drag it. A label says what will happen before you let go, and **Escape** cancels. Dragging a table cell inside its table moves the column; dragging it out of the table moves the whole table. The right-click menu also has **Move up**, **down**, **left** and **right**.

Hold **Shift** and click to select several things, then right-click one of them.

![The right-click menu on a shared button](docs/menu.png)

**Colours and style…** shows each choice on the page at once. Hover over a square to see the colour's name.

![Choosing colours with a live preview](docs/style.png)

While you edit, buttons and links in your app do nothing. Click **Use the app** to use it normally, for example to sign in or open another page.

### 2. Send it

Each change appears in the panel as one short line. Remove any you do not want, then click **Send to AI**. Unsent changes stay if the page reloads, and changes from several pages can be sent together. If the panel is in the way, drag it by its top edge; double-click there to put it back.

### 3. Check the result

The page reloads with the real change. A type check looks for code the change may have broken elsewhere, and lists only new problems. A moving bar at the top of the panel shows that it is still going, so wait for the result before you click **Keep**. Close any message with its cross. Open **Code changes** to see every line. **Keep** accepts it in the copy, and **Undo** puts the files back.

![The finished change with its code](docs/review.png)

### 4. Apply it to your project

**Apply to project…** opens a confirmation with your project's folder and the exact lines. Nothing is written until you click **Apply**.

![The confirmation before anything is written](docs/apply.png)

### 5. Roll back if needed

**Roll back…** restores the old files, even after a restart. It undoes one apply at a time, newest first.

**Recover**, always at the bottom of the panel, lists every change applied to your real project and rolls back the newest. If a change stops your app from opening, use the recovery address that Nudge prints when it starts: it works without your app, as long as Nudge is running.

Nudge never commits or pushes. When you are happy, do that yourself. If you have already pushed, rolling back changes only your local files, so commit and push again, or use `git revert`.

### 6. Look back

**History** shows every prompt, answer and decision for this project, newest first. It is kept after Nudge closes.

![History with a prompt, the answer and its code changes](docs/history.png)

## Ways to use it

| You want to | Do this |
|---|---|
| Widen a table column | Click the column and drag its right edge |
| Swap two tables | Drag one onto the middle of the other. Or Shift + click both, right-click, then **Swap the two tables** |
| Move a column | Drag it to its new place in the table |
| Change several buttons at once | Shift + click each one, then right-click |
| Remove a column | Right-click it, then **Delete column** |
| Fix a heading or button label | Double-click it and type. **Enter** keeps it, **Escape** cancels |
| Change a text box's hint or label | Right-click the text box, then **Hint text…** or **Label text…** |
| Change a background, text or border colour | Right-click, then **Colours and style…** |
| Restyle one button, not all of them | Right-click, **Describe a look…**, and leave **Only this one** selected |
| Restyle a button everywhere | Right-click and choose **All … places that use …** |
| Use Cursor, ChatGPT or another tool | Click **Copy prompt** and paste it there |

## Connect an AI

Claude Code needs no key: Nudge uses the sign-in you already have. For any other AI, click **Add AI** at the bottom of the panel and paste your API key. It opens in the same window. Nudge recognises many keys, checks them with the company, and lists the models.

<img src="docs/connect-ai.png" alt="The page for connecting an AI" width="520">

Supported: OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, xAI, DeepSeek, Mistral, Ollama on your own computer, and other OpenAI-compatible services.

These connections have been tested against a stand-in service, **not yet with real keys**. Claude Code has been tested for real.

## Safety and privacy

- **The AI works only in the copy.** It can read, search and edit files there. It cannot run commands, open `.env` or login files, or reach your real project. It also cannot change files that run by themselves, such as `package.json`, configuration files and `node_modules`.
- **Only you can apply.** The confirmation, your API keys and your history are on Nudge's own pages, shown over your app. Scripts in your app cannot read them or press their buttons.
- **Nothing is sent to Nudge's author.** There is no tracking and no account.
- **Your own edits are safe.** If a file in your project changed after the copy was made, Apply stops and names the file.
- **Your code goes to the AI you choose.** The prompt and the files it reads are sent to that company, and your account there is charged. Check that you may share the code first, especially for client work.
- **API keys are saved as plain text** in `.nudge/ais.json` in your home folder. **Remove** on the settings page deletes the key.
- **Your app still runs for real.** The copy uses whatever database or services its settings point to, so use test ones. If a live address is written in your project's code, the copy will talk to that live service too: saving or deleting there is real. Check before you click **Use the app**.

[SECURITY.md](SECURITY.md) has more detail, what Nudge cannot protect you from, and how to report a problem privately.

Nudge keeps its files in its own folder: working copies in `.copies`, kept changes in `patches`, the old files from each apply in `backups`, and past prompts and answers in `history`. All four can contain your project's code or text. To clear the history, stop Nudge and delete the project's file in `history`.

## Limits

- React only, with Vite or Next.js. Next.js projects that use webpack are not supported.
- Tested only on Windows 11 with Chrome.
- Unsent changes stay through a reload, but are lost when you close the tab or restart Nudge.
- Colours that exist only in a configuration file, such as `tailwind.config.js`, cannot be added there by the AI.
- If your app forbids frames, Nudge offers to open its pages in a new window instead.
- Project colours are found for Tailwind 4 only. With other set-ups, use **Another colour**.
- Things move to a place before, after or instead of something else, not to any point on the page. Dropping something on the box next to it places it beside that box, not inside. To put it inside, use **Describe a look…** and say so.
- Rows that come from your data cannot be reordered in the code. The AI should leave such a move out and say so.
- While a column is being moved, rows with merged cells may look out of line in the preview. The AI is told to line them up.
- Text made of several parts, such as `Hello {name}`, cannot be typed over. Use **Describe a look…** instead.
- A described look has no live preview. You see it after the AI has made it.
- Each start makes a fresh copy. Apply what you want before closing; anything else stays only as a file in `patches`.
- Two different components with the same name are counted together.
- The type check needs a TypeScript project, and finds broken code, not a wrong look. Check the page and the code yourself too. The first check in a large project can take a minute; you can keep a change without waiting for it.
- Rolling back does not undo database changes.
- One session per project at a time.
- In Next.js, the panel may not appear on a "page not found" screen.

## Development

```sh
cd tool
npm test
```

The tests need Chrome. They use stand-ins, so they need no AI and no keys.

| Path | What it is |
|---|---|
| `tool/start.js` | Copies a project and runs it |
| `tool/labels.js` | Adds the file and line to every element |
| `tool/overlay.js` | Selection, menus, preview and prompts |
| `tool/ai.js` | Runs the AI in the copy, then waits for your review |
| `tool/type-check.js` | Finds problems that a change added |
| `tool/providers.js` | Connections to the AI companies |
| `tool/history.js` | Keeps every prompt, answer and decision |
| `tool/original.js` | Apply and roll back: the only code that writes to your real project |
| `sample-app`, `sample-next` | Small apps for the demo and tests |

## Licence

Copyright (c) 2026 Vandit Doshi. Nudge is **not open source**. The code is public so that you can see what it does before you run it. It is offered under the [PolyForm Strict License 1.0.0, with an added permission for use at work](LICENSE).

| You may | You may not |
|---|---|
| Use Nudge for free, for yourself, at your job or on client projects | Sell it, charge for it, or offer it as a paid or hosted service |
| Read the code | Change it, or build something new from it |
| Report problems and suggest ideas in Issues | Share copies, or publish it under another name |

This is a short summary. The [LICENSE](LICENSE) file is what counts. The code Nudge writes in your project is yours.

For any other use, ask first by opening an issue. Because changes are not licensed, pull requests are not accepted.
