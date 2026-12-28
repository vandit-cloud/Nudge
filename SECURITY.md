# Security

## Report a problem

Please do not open a public issue for a security problem. On this repository's **Security** tab, choose **Report a vulnerability**. Say what you did, what happened, and which version of Nudge you used.

Only the newest version is supported. Nudge is a beta made by one person, so a reply can take some days. Read [Before you use the beta](README.md#before-you-use-the-beta) first.

## How Nudge protects you

- It listens only on your own computer, on a new address with a new random key at each start.
- The AI works only in a copy of your project. It cannot run commands, open `.env` or login files, or change files that run by themselves, such as `package.json`, configuration files and `node_modules`.
- Your real project changes only when you press **Apply** or **Roll back** and confirm the exact lines.
- That confirmation, your API keys and your history are on Nudge's own pages, which scripts in the app you are editing cannot read or control.
- Nudge cannot open or change a website by its address. It needs the project's source code on your computer, and it never commits, pushes or deploys.
- Nudge sends nothing to its author. Prompts and code go only to the AI you choose.

## What it cannot protect you from

- **Starting a project runs its code.** Nudge installs its packages and starts it, as `npm install` and `npm run dev` do. Use it only with projects you trust.
- **A copy can still talk to live services.** If a live database or API address is written in the project's code, or set in the terminal you start Nudge from, the copy uses it. Use test ones.
- Scripts in the app you are editing can see Nudge's panel and could send changes to the AI in the copy, using your AI account. They cannot apply them to your project.
- An AI can make mistakes or be misled by text in a project. Read the code changes before you press **Keep** and **Apply**. The copy runs a change as soon as the AI makes it, before you review it.
- API keys are saved as plain text in `.nudge/ais.json` in your home folder. Other programs you run can read that file.
