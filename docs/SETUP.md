# Set up Nudge with your project

This guide takes you from nothing to your first change. Allow about 15 minutes, or longer if your project needs a database.

- [1. Check that your project fits](#1-check-that-your-project-fits)
- [2. Install Nudge](#2-install-nudge)
- [3. Try the sample first](#3-try-the-sample-first)
- [4. Make a settings file for tests](#4-make-a-settings-file-for-tests)
- [5. Set up a test database](#5-set-up-a-test-database)
- [6. Start Nudge with your project](#6-start-nudge-with-your-project)
- [7. Connect an AI](#7-connect-an-ai)
- [8. Make your first change](#8-make-your-first-change)
- [Every day](#every-day)
- [If something goes wrong](#if-something-goes-wrong)

## 1. Check that your project fits

| Your project | Works? |
|---|---|
| React with Vite | Yes |
| Next.js with the App Router and Turbopack | Yes |
| Next.js with webpack | No |
| Next.js with only the Pages Router | Not tested |
| Vue, Svelte, plain HTML or another framework | No |

Also check that:

- your components are in `.tsx` or `.jsx` files. Nudge cannot point to elements written in `.js` files
- in Next.js, the root layout is a `.tsx` or `.jsx` file with a `<body>` tag. The panel is added there
- `npm run dev` already works in your project. If it does not start by itself, it will not start in Nudge either

Nudge has been tested only on Windows 11 with Chrome.

## 2. Install Nudge

You need [Node.js](https://nodejs.org) 24 and [Git](https://git-scm.com). Check them with:

```sh
node --version
git --version
```

Then:

```sh
git clone https://github.com/vandit-cloud/Nudge.git
cd Nudge/tool
npm ci
```

Optional: run `npm link` once in the same folder. After that, the `nudge` command works from any folder. This guide uses `nudge`. Without the link, stay in `Nudge/tool` and write `node start.js` instead.

## 3. Try the sample first

```sh
npm run demo
```

Open the address it prints and drag something. This shows that Nudge works on your computer before your own project is involved. Stop it with **Ctrl+C**.

## 4. Make a settings file for tests

Skip this step if your project has no `.env` file.

Nudge never copies your `.env` files, because they may point to live data. Give the copy its own settings instead:

1. Make a new file **outside your project**, for example `my-project-test.env`.
2. Put in the same names as in your `.env`, with **test values**:

   ```text
   DATABASE_URL="postgresql://tester:password@127.0.0.1:5432/my_project_test"
   SESSION_SECRET="any-long-text-for-testing"
   ```

3. For services you do not need, such as email, payments or file storage, use a test account or a value that leads nowhere. Do not copy the live keys.

The file becomes `.env` in the copy. Never upload it.

> **Check your terminal too.** A setting that already exists in the terminal, such as `DATABASE_URL`, usually wins over the file. If you ever set a live address there, open a new terminal first.

## 5. Set up a test database

Skip this step if your project has no database. **Never use the live one:** when you use the app in Nudge, saving and deleting are real.

1. Create an empty database on your own computer, and put its address in the file from step 4.
2. Start Nudge as in step 6. It prints a line that starts with `Working copy:`.
3. Open a second terminal **in that working copy folder**. Its `.env` holds your test address.
4. Run your project's own commands to create the tables and add sample data. With Prisma, for example:

   ```sh
   npx prisma generate
   npx prisma migrate deploy
   npx prisma db seed
   ```

5. Reload the page.

The tables stay in your test database, so you do this again only when they change. The working copy is replaced at each start, so code that your project generates may be missing next time. If so, add the command to your project as a `postinstall` script, or run it again.

## 6. Start Nudge with your project

```sh
nudge "path/to/your-project" --env "path/to/my-project-test.env"
```

Leave out `--env` if you skipped step 4. If the app is in a folder of its own, such as `frontend`, point to that folder. If it needs a separate backend, start the backend yourself, also with test settings.

The first start installs your packages in the copy, which can take a few minutes. Then it prints:

- the **address** of your app, with the Nudge panel in it
- the **working copy**, where the AI makes its changes
- a **recovery address**, for rolling back when your app no longer opens

**If your app needs a sign-in,** click **Use the app** in the panel, sign in with a test user, go to the page you want, and click **Edit**. Signing in through Google or a similar service often fails, because the address of the copy can change at each start. Use a user with a password if you can.

## 7. Connect an AI

| You have | Do this |
|---|---|
| Claude Code | Run `claude` once in a terminal and sign in. Nudge then uses it by itself |
| An API key from another company | Click **Add AI** in the panel and paste the key |
| Neither | Use **Copy prompt** and paste it into any AI tool |

Your own account is used and charged. Connections by API key have been tested only against a stand-in so far.

## 8. Make your first change

1. **Commit your work in your real project first.** Then you can always go back.
2. Double-click a title and type something else.
3. Click **Send to AI**, and wait while the bar at the top of the panel moves.
4. Read **Code changes**, and wait for the type check.
5. Click **Undo** to throw it away, or **Keep** to accept it in the copy.
6. To put it in your real project, click **Apply to project…**, read the lines, and confirm.
7. Look at the result in your real project, then commit and push it yourself. Nudge never does that.

## Every day

- **Start:** the same `nudge` command. Later starts are quicker, because the packages are already there.
- **You changed your project outside Nudge?** Restart, so the copy gets the changes.
- **Apply before you stop.** Each start makes a fresh copy. Kept changes that you did not apply stay only as a file in `patches`.
- **The first visit to a page is slow** after each start, because it is prepared then. The next visits are quick.
- **Update Nudge:** stop it, then run `git pull` and `npm ci` in `Nudge/tool`. [CHANGELOG.md](../CHANGELOG.md) says what is new.

## If something goes wrong

| What you see | What to do |
|---|---|
| `No package.json in …` | Point to the folder of the app itself, such as `my-project/frontend` |
| `This beta supports Next.js and Vite projects only.` | The project uses something else, or the app is in another folder |
| `This project is already open in Nudge` | Close the other Nudge window with **Ctrl+C** |
| `npm install failed` | Run the install in your own project. If that fails too, fix it there first |
| `Next.js did not start within a minute` | Read the message above it. Then start again, which is often quicker |
| The app reports a missing setting | Add that name to your test settings file and restart |
| The app cannot reach the database, or a table is missing | Check that the test database is running, then repeat step 5 |
| The page opens without the Nudge panel | Check step 1. In Next.js, open a normal page, not a "page not found" screen |
| `Claude Code was not found on this computer` | Install it, sign in once, and restart Nudge from a new terminal |
| `Nothing was changed.` | Read the AI's reason. Often the text comes from data and is not in the code |
| Apply says your project has changed since the copy was made | Someone edited the same file. Restart Nudge and make the change again |
| Roll back says your project has changed since | You edited the file after applying. Use Git to undo the change |
| Your app does not open after an apply | Open the recovery address from the terminal, and roll back there |

Still stuck? [Open an issue](https://github.com/vandit-cloud/Nudge/issues) with the message you see, your framework and its version. **Leave out passwords, keys, addresses of databases and client details.** For security problems, use [SECURITY.md](../SECURITY.md) instead.
