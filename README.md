<p align="right">
  <sub>
    🌐 Language&nbsp;&nbsp;
    <a href="./README.md">English</a>
    &nbsp;|&nbsp;
    <a href="./README.ko.md">한국어</a>
  </sub>
</p>

<p align="center"><img src="src-tauri/icons/icon.png" width="128" alt="CalForPickle logo"></p>

# CalForPickle

[![Release](https://img.shields.io/github/v/release/sungmin-c/CalForPickle)](https://github.com/sungmin-c/CalForPickle/releases/latest)
[![License: MIT](https://img.shields.io/github/license/sungmin-c/CalForPickle)](LICENSE)
![Windows](https://img.shields.io/badge/platform-Windows-blue)

A minimalist Windows desktop calendar that an AI agent can read and write. Your events live as plain JSON in your own private GitHub repo. "Pickle" is the author's agent; any agent that can use git works.

**[Download for Windows](https://github.com/sungmin-c/CalForPickle/releases/latest)**

- Lives on the desktop: pinned, it sits under the desktop icons, above the wallpaper. Tray only, no taskbar button.
- Your events and tasks are JSON files in **your own private GitHub repo** (`data/events/YYYY-MM.json`, `data/tasks.json`). The app syncs through the GitHub Contents API; Pickle (or any agent) clones the same repo and commits to `main`.
- Edits save locally at once and push 15 s after the last change. Pulls happen once a day after 07:00, every hour while the window is visible, and when you press "Sync now".
- Times follow this PC's Windows time zone (read when the app starts). All-day events show on the same date everywhere.
- Merging is per item id; the later `updatedAt` wins. Deletes are soft (`"deleted": true`).
- Works offline with no GitHub at all; data then stays on this PC only.

### Install and connect

1. **Install.** Download `CalForPickle_<version>_x64-setup.exe` from [Releases](https://github.com/sungmin-c/CalForPickle/releases/latest) and run it. The installer is not code-signed, so Windows SmartScreen may say "Windows protected your PC": click **More info → Run anyway**.
2. **Connect the app.** Gear icon → **Connect with GitHub** → copy the code, **Open GitHub**, enter it and approve. The app uses the private repo `calforpickle-data` in your account and creates it if missing; it refuses a public one. The token goes to Windows Credential Manager, never to a file. GitHub's `repo` permission covers all your repositories; for access limited to one repo, use step 3 instead.
3. **Or a token (Advanced).** Create an **empty private** repo, then a [fine-grained token](https://github.com/settings/personal-access-tokens/new): *Only select repositories* → that repo, *Repository permissions → Contents: Read and write*. Gear icon → *Advanced: enter a token* → owner, repo, token → **Save and connect**. If GitHub later rejects the saved token, the app shows **Reconnect**; changes stay on this PC until you connect again.
4. **First sync.** On first sync the app writes `AGENT_GUIDE.md` (schema, timezone, write procedure) and `upcoming.json` (next 14 days) to the repo.
5. **Connect AI agents (PC and phone).** Give each agent access to **that repo only** (for a GitHub App: add the repo under *Only select repositories*; an app you only signed in to cannot see private repos). Gear icon → **AI agents** → **Copy prompt** copies a setup prompt with your owner/repo filled in; paste it into the agent. Any agent that can use git (like Pickle) or has a GitHub connector works. To write it yourself:

```text
My calendar lives in the private GitHub repo <owner>/<repo>. Before reading or changing any event, task or diary, read AGENT_GUIDE.md in that repo and follow it exactly.
Start every commit message with your name (e.g. "Pickle: add dentist appointment").
If the guide names you as the diary writer, set up a routine that writes the diary of the day that just ended (yesterday) every day at 00:00 in my timezone, as section 8 of the guide says.
```

6. **Daily diary.** Gear icon → **AI agents** → **Diary writer** (Pickle by default). Only that agent writes `diary/YYYY/MM-DD.md` each night from the day's events and the issues it researched, appending below anything you already wrote that day. The diary follows the app's language.

### Using it

- **Double-click a day** (or Enter on it): that day's checklist. One line per item, Enter for the next line, Esc saves and leaves.
- **"+N"** in a full day opens the same checklist with every line.
- **Click an event** to edit or delete it. The checkbox before a repeating event marks that day's occurrence done. A repeating event asks before deleting every occurrence.
- **Routine**: a new event (title and dates). Below it, every repeating routine; click one to edit it. Repeats are made by Pickle ("every Monday ..."). Each routine in the list can be hidden, edited or deleted, and single days can be skipped by date (**Day to skip** in the edit window) and restored later.
- **Book icon** (header): the diary window. Write on the lined page; it saves as you type. Changing text already saved asks for the diary password; ticking a checkbox does not. Put photos anywhere on the page with **Add photo**, drag and drop, or paste (Ctrl+V); drag to move, drag the corner to resize, × to delete (also from the repo). Before upload each photo is redrawn, which drops its location and camera data (EXIF), with the long side cut to 1600px. Search by date (`12/5`, `2026-12-05`) or a word. Gear → **Diary password** asks for a password each time it opens. Diary files stay unencrypted so agents can read them; the password only keeps the window shut on this PC. Forgot it? Sign in to GitHub again from the diary window.
- **☰** shows the memo panel (tasks without a day). **Gear**: language (한국어 / English; English shows US federal holidays, Korean shows Korean ones), GitHub connection, start with Windows, background opacity, keyboard shortcuts.
- **Pin** (header, left of the gear): pinned, the calendar sits on the desktop under the icons, fixed in place; wherever no icon covers it, clicks work as usual (buttons, double-clicking a day, typing), while hovering and dragging don't. Spots covered by an icon don't respond, so place it on empty desktop. Unpinned, it is only for moving and resizing (no editing). The whole window must fit on one monitor to pin.
- **×** hides to the tray. To quit, use the tray icon menu → Quit (it pushes pending edits first).

### Footprint

Measured on Windows 11, v0.1.1, idle, 2026-11-25.

| | Size |
|---|---|
| Installed size | 8.5 MB (`calforpickle.exe` 8.4 MB) |
| Memory, app process | 45 MB working set, 14 MB private |
| Memory, incl. WebView2 | about 580 MB working set, 254 MB private (7 `msedgewebview2` child processes) |

The window is a WebView2 page, so most memory sits in the WebView2 child processes, not in `calforpickle.exe`. Working-set totals count shared pages more than once; private memory is the closer figure.

### Where your data lives

| Place | What |
|---|---|
| This code repo | App code only. No user data, tokens or machine paths |
| Your private data repo | Events, tasks, `AGENT_GUIDE.md`, `upcoming.json`, `diary/` |
| `%APPDATA%\CalForPickle` | Local copy, window settings, sync state, diary password hash (`diary-lock.json`) |
| Windows Credential Manager | The GitHub token (`CalForPickle` / `github-pat`) and its refresh token for automatic renewal (`github-refresh`) |

### Security

- The GitHub token is stored only in Windows Credential Manager. It is never returned to the UI or written to a file.
- The app refuses to connect to a public repo, and re-checks that the repo is private.
- The UI can only read and write the files the app syncs (`data/tasks.json`, `data/events/YYYY-MM.json`, `AGENT_GUIDE.md`, `upcoming.json`, plus `diary/YYYY/MM-DD.md` and the diary photos `diary/YYYY/MM-DD.json`, `diary/YYYY/MM-DD/*.jpg`), so a compromised page cannot touch e.g. `.github/workflows/`.
- Content-Security-Policy `default-src 'self'`; the webview has no network access of its own.
- "Connect with GitHub" grants the OAuth `repo` scope (all your repositories). For the narrowest access, use a fine-grained token limited to the one data repo (Contents: read and write) instead.
- The installer is not code-signed (see Install). Report vulnerabilities privately via the repo's **Security** tab → **Report a vulnerability**, not as a public issue.

### Build

```sh
npm install
npm run tauri dev     # dev mode
npm test              # vitest
npm run tauri build   # installer
```

Needs Rust and the [Tauri 2 prerequisites](https://tauri.app/start/prerequisites/).

## License

MIT
