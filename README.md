<div align="center">

# Youtube Create

**An AI film studio for YouTube that runs on your own Windows PC.**

From one chat message to a finished video: idea, script, visuals, narration, editing and MP4 export.

<a href="https://github.com/LOC-DEV71/Youtube-Studio-Agents/archive/refs/heads/main.zip"><img src="images/download-windows.svg" alt="Download for Windows 10 and 11" width="340"></a>
<a href="https://loc-dev71.github.io/Youtube-Studio-Agents/"><img src="images/try-demo.svg" alt="Try the interface in your browser" width="340"></a>

Unzip it and double-click <b>INSTALL.bat</b>. It sets up the rest.<br>
Or try the interface in your browser first, in English or Vietnamese. It uses sample data and needs no account.

![Windows 10 | 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4)
![Node.js 22.19+](https://img.shields.io/badge/Node.js-22.19%2B-339933)
![Bun](https://img.shields.io/badge/Bun-workspace-000000)
![License Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue)

**English** · [Tiếng Việt](README.vi.md)

[Install](#install) · [Your first film](#your-first-film) · [Configuration](#configuration) · [Troubleshooting](#troubleshooting) · [User guide](GUIDE.md)

<img src="images/en/kaori.png" alt="The Kaori assistant page" width="900">

</div>

> [!IMPORTANT]
> The app's interface and its assistants currently speak **Vietnamese**. Films can be made in other languages, including English. This documentation gives the Vietnamese label next to each English name. A language setting is planned; the [live demo](https://loc-dev71.github.io/Youtube-Studio-Agents/) already shows the interface in both languages.

## Features

| | |
|---|---|
| **Kaori, your secretary** | Knows the state of every film, hands work to each film's assistant, answers questions and remembers your habits |
| **A team of AIs** | Claude, Codex and Gemini step in for each other when one is close to its usage limit. DeepSeek runs only when you choose it |
| **Studio** | Timeline, live preview, captions, sound, 3D, automatic checks and MP4 export |
| **Narration** | ElevenLabs, or Kokoro for free on your own machine |
| **Media sources** | Wikimedia Commons, NASA, Internet Archive, Google Flow and Freesound (CC0 only). Sources and licences are recorded |
| **YouTube analytics** | Several channels, daily views and the moments viewers leave. Read-only: it never posts or changes anything |
| **Google Drive** | Backs up finished films, verifies every file before freeing disk space, and brings films back on request |
| **Reminders** | Renewals and weekly, monthly or yearly tasks, with Windows notifications |
| **Notes** | Plain notes that save as you type, with search and pins. Kaori can read them and write in them |
| **Remote control** | Message the AI and follow progress from your phone |
| **App lock** | Password and face unlock, recognised locally |
| **Updates** | Tells you when this repository has a new version. Press **Update** and it goes in the next time the app starts |

<table>
<tr>
<td><img src="images/en/analytics.png" alt="The Analytics page with sample data"></td>
<td><img src="images/en/reminders.png" alt="The Reminders page with sample data"></td>
</tr>
<tr>
<td align="center">Channel analytics (sample data)</td>
<td align="center">Reminders (sample data)</td>
</tr>
</table>

## Install

1. [**Download the ZIP**](https://github.com/LOC-DEV71/Youtube-Studio-Agents/archive/refs/heads/main.zip) and unzip it into a short path such as `C:\YoutubeCreate`.
2. Double-click **`INSTALL.bat`**.
3. Open **Youtube Create** from your Desktop.

The installer adds Node.js, Bun, FFmpeg and Google Chrome if they are missing (through `winget`), downloads the libraries, builds the app and creates a shortcut. It needs an internet connection and takes a few minutes. If it stops halfway, run it again.

> [!NOTE]
> Windows may warn you about files downloaded from the internet. The installer is not code-signed, and you can read what it does in [`install.ps1`](install.ps1). Keep the folder where it is afterwards, because the app runs from it.

### Connect an AI

You need **at least one**:

| AI | How to connect |
|---|---|
| Claude | Install [Claude Code](https://claude.com/claude-code), run `claude` and sign in |
| Codex | Install [Codex CLI](https://github.com/openai/codex), run `codex` and sign in |
| Gemini | Install [Antigravity](https://antigravity.google/download) with its `agy` command, run `agy` and sign in |
| DeepSeek | Install Claude Code (no sign-in needed), then enter an API key in the app. Billed by usage |

The app uses the accounts signed in on your PC, so limits and costs follow your own AI plans.

### Manual install

<details>
<summary>For people who prefer the command line</summary>

| Software | Used for | Install from PowerShell |
|---|---|---|
| Git | Getting the source | `winget install Git.Git` |
| Node.js 22.19 or later | Running the app | `winget install OpenJS.NodeJS.LTS` |
| Bun | Libraries and build | `winget install Oven-sh.Bun` |
| FFmpeg | Video and audio | `winget install Gyan.FFmpeg` |
| Google Chrome | Preview and export | `winget install Google.Chrome` |

Open a **new** PowerShell window after installing these, then run:

```powershell
git clone https://github.com/LOC-DEV71/Youtube-Studio-Agents.git
cd Youtube-Studio-Agents\hyperframes
bun install
bun run build
cd ..
.\hyperframes\app-windows\dong-goi.bat
& ".\Youtube Create.exe"
```

To run it in a browser and see the error log, use `.\chay-studio.bat`. The app opens at `http://127.0.0.1:5190`.

</details>

### Free Kokoro narration (optional)

```powershell
winget install astral-sh.uv
uv venv giong-doc
uv pip install --python giong-doc kokoro-onnx soundfile
```

Kokoro does not read Vietnamese. Use ElevenLabs for Vietnamese films.

## Your first film

1. Open **Settings** (*Cài đặt*) and choose an AI and a voice.
2. Go to **Ideas** (*Ý tưởng*) and describe the film. For example: *"A 2-minute film in English about a day in the Stone Age, in a paper-cut style."*
3. When you like the script, press **Make this a film** (*Làm thành phim*).
4. In **Studio**, watch the film grow scene by scene. Ask for changes in plain words.
5. Export it, then find it under **Finished videos** (*Video đã xong*).

The [user guide](GUIDE.md) covers every page.

## Configuration

Keys are entered on the app's **Settings** page; there is no code to edit. Everything here is optional, so set up only what you need.

| Settings tab | Service | Where to get it | Then, in the app |
|---|---|---|---|
| **AI assistant** (*Trợ lý AI*) | DeepSeek | [Create an API key](https://platform.deepseek.com/api_keys) · [Top up](https://platform.deepseek.com/top_up) | Paste the key |
| **Pictures and video** (*Ảnh và video*) | Google Flow | [Open Flow](https://labs.google/fx/tools/flow) · [Claude in Chrome extension](https://claude.com/chrome) | Enter the email of the Chrome profile signed in to Flow |
| **Pictures and video** (*Ảnh và video*) | Freesound | [Open Freesound](https://freesound.org/) | Enter the email of the Chrome profile signed in to Freesound |
| **Narration** (*Giọng đọc*) | ElevenLabs | [Create an API key](https://elevenlabs.io/app/developers/api-keys) · [Voice library](https://elevenlabs.io/app/voice-library) | Paste the key, then choose a model and voice |
| **Google Drive** | Google Cloud | [Create a project](https://console.cloud.google.com/projectcreate) · [Enable Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) · [Publish the app](https://console.cloud.google.com/auth/audience) · [Create a Desktop app client](https://console.cloud.google.com/auth/clients) | Paste the Client ID and Client secret, then sign in |
| **YouTube** | Google Cloud | Enable the [Data API](https://console.cloud.google.com/apis/library/youtube.googleapis.com) · [Analytics API](https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com) · [Reporting API](https://console.cloud.google.com/apis/library/youtubereporting.googleapis.com) | Add each channel. Uses the same client as Google Drive |
| **App lock** (*Khóa app*) | Gmail | [Create an app password](https://myaccount.google.com/apppasswords) (needs 2-Step Verification) | Paste it to allow password recovery by email |

The guide has the [Google steps in full](GUIDE.md#connect-google-drive-and-youtube).

**Remote control** is free with Cloudflare and needs no account. Run `winget install --id Cloudflare.cloudflared`, then press **Remote control** (*Điều khiển từ xa*) in the sidebar, turn it on and scan the code with your phone. [How it works](GUIDE.md#remote-control)

### Privacy

- Films, chats and settings stay on your PC. Keys are kept in `%USERPROFILE%\.studio-lam-phim`. None of them are part of this repository.
- The app sends no usage statistics to HeyGen or to the author.
- To look for updates, the app asks GitHub a few times a day. Nothing is downloaded until you press **Update** (*Cập nhật*).
- What you write in a chat goes to the AI provider you chose. Other services are contacted only when you use them.
- The assistants run real commands on your PC. Only open films from sources you trust.

## Troubleshooting

| Problem | What to do |
|---|---|
| `bun`, `node` or `ffmpeg` is not recognised | Close PowerShell and open a new window |
| `bun run build` fails | Run `bun install` again inside `hyperframes`, then build again |
| `INSTALL.bat` says winget is missing | Install **App Installer** from the Microsoft Store and run it again |
| The app does not open | Run `chay-studio.bat` to read the error, and check that nothing else is using port 5190 |
| An AI says it is not signed in | Run `claude`, `codex` or `agy` in PowerShell and sign in again |
| Google shows `access_denied` | Press **Publish app** in Google Auth Platform |
| Google shows `redirect_uri_mismatch` | Create the OAuth client again as a **Desktop app** |
| YouTube charts are empty | YouTube counts 2 to 3 days late. Thumbnail figures start 1 to 2 days after connecting |
| Forgotten app-lock password | Delete `lock.json` in `%USERPROFILE%\.studio-lam-phim` |

## Development

```text
Youtube-Studio-Agents
├─ INSTALL.bat, install.ps1     One-click installer
├─ cap-nhat.ps1                 Installs a downloaded update
├─ chay-studio.bat              Runs the app in a browser
├─ docs                         The live demo, built from packages/studio/demo
├─ hyperframes
│  ├─ app-windows               Windows app (C#, WebView2)
│  ├─ packages/studio
│  │  ├─ vite.agent*            Server: AI, Drive, YouTube, app lock
│  │  ├─ src/components/agent   The app's pages
│  │  ├─ demo                   Sample data and English text for the live demo
│  │  └─ src/i18n/vi.txt        Vietnamese translation
│  ├─ registry, skills          HyperFrames blocks and skills
│  └─ packages/*                Core, player and renderer
├─ tien-ich                     Extra film-making skills for the AIs
└─ khuon-mat                    Face recognition models
```

Before sending a change, run this in `hyperframes\packages\studio`:

```powershell
bun x tsc --noEmit
bun x vitest run vite.agent src/components/agent src/i18n src/styles
```

To rebuild the live demo, run `bun packages/studio/demo/build.mjs` in `hyperframes`.

Interface edits show up at once. Editing `vite.agent*` restarts the server, so avoid it while an AI is working.
Report problems in [Issues](https://github.com/LOC-DEV71/Youtube-Studio-Agents/issues) with the steps to reproduce them, and remove keys and email addresses from screenshots.

## License and credits

Released under the [Apache License 2.0](LICENSE). Based on [HyperFrames](https://github.com/heygen-com/hyperframes) by HeyGen (commit `43b7246`).

Main changes: a Vietnamese interface, the pages and assistants described above, a Windows app, no HeyGen account required, and the original documentation and regression suite left out.

This is not an official HeyGen product. Third-party components keep their own licences; see [CREDITS.md](hyperframes/CREDITS.md) and the licence files beside them. Product names and logos belong to their owners.
