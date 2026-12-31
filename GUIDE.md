# User guide

For installation, see the [README](README.md). This page covers everyday use. Vietnamese labels are in *italics*, as they appear in the app. [Đọc bằng tiếng Việt](HUONG-DAN.md).

- [Opening and closing](#opening-and-closing)
- [The pages](#the-pages)
- [What to ask Kaori](#what-to-ask-kaori)
- [Making a film in Studio](#making-a-film-in-studio)
- [Back up to Drive and free disk space](#back-up-to-drive-and-free-disk-space)
- [Connect Google Drive and YouTube](#connect-google-drive-and-youtube)
- [Remote control](#remote-control)
- [Updates](#updates)
- [App lock](#app-lock)
- [Folders](#folders)
- [Before you publish a video](#before-you-publish-a-video)

## Opening and closing

| To | Do this |
|---|---|
| Open | Double-click `Youtube Create.exe`, or `chay-studio.bat` |
| Close the window | The app stays in the system tray and the AIs keep working. Click the icon to bring it back |
| Quit | Right-click the tray icon and choose *Tắt hẳn* |

## The pages

| Page | What it is for |
|---|---|
| **Kaori** (*Thư ký Kaori*) | Ask how films are going, hand out work, or get help with anything else. In the Windows app you can also circle part of the app to ask about it, or speak |
| **Home** (*Trang chính*) | Films in progress, recent ideas and new exports |
| **Ideas** (*Ý tưởng*) | Plan films and write scripts. *Làm thành phim* turns an idea into a film |
| **Studio** | Edit and export the open film |
| **Finished videos** (*Video đã xong*) | Watch exports, open the film behind them or their copy on Drive |
| **Analytics** (*Phân tích*) | Choose a channel and period. Click a video to see where viewers leave |
| **Reminders** (*Nhắc nhở*) | Add, edit and tick off. Reminders work by day, not by the hour |
| **Notes** (*Ghi chú*) | Write anything; it saves as you type and the first line is the title. Search, pin, delete and undo |
| **Settings** (*Cài đặt*) | AIs, pictures and video, film style, narration, YouTube, Google Drive and app lock |

## What to ask Kaori

Kaori answers in Vietnamese unless you ask for another language.

- *"Which films are unfinished?"*
- *"Carry on with the film ..."*
- *"Which channel is getting more views?"*
- *"Remind me that Claude renews on the 5th of every month."*
- *"Back up the film ... to Drive, then free the disk space."*

Kaori does not edit films directly. Each film has its own assistant, and several orders run one after another.

## Making a film in Studio

1. Press the chat button at the bottom right and say what you want in plain words.
2. The AI builds scene by scene, checks its own work and reports back. You can watch the film while it grows.
3. If you do not like a change, press **Undo** (*Hoàn tác*) on the timeline or describe it more exactly, for example *"the text at 20 seconds is too small"*.
4. Export when you are happy with it.

With **Work as a team** (*Phối hợp với nhau*) switched on in Settings, the AIs ask each other for pictures and script checks, and take over when one reaches its limit. The app never calls DeepSeek by itself, because it is billed by usage.

## Back up to Drive and free disk space

Only Kaori can do this, and only when you ask.

1. Kaori uploads the whole project and its exported videos to Google Drive.
2. The app compares every file with the copy on Drive.
3. Only when all of them match does it delete the film's pictures, clips, sounds and exports from your PC. Scripts, chats and the film's page stay.

If a file is missing, or the film changed after the upload, nothing is deleted. To work on an old film again, ask Kaori to bring it back.

## Connect Google Drive and YouTube

You do this once for both:

1. [Create a project](https://console.cloud.google.com/projectcreate) in Google Cloud. Keep it selected when you open the links below.
2. Enable the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). For channel figures, also enable the [YouTube Data API](https://console.cloud.google.com/apis/library/youtube.googleapis.com), [YouTube Analytics API](https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com) and [YouTube Reporting API](https://console.cloud.google.com/apis/library/youtubereporting.googleapis.com).
3. In [Google Auth Platform](https://console.cloud.google.com/auth/audience), choose **External** and press **Publish app**.
4. Under [Clients](https://console.cloud.google.com/auth/clients), create a client of the type **Desktop app**.
5. In the app, open **Settings → Google Drive**, paste the Client ID and Client secret, and press *Đăng nhập Google*.
6. Open **Settings → YouTube**, add each channel and tick every box Google shows.

On Drive, the app can see only the files it uploaded itself. On YouTube, it can only read figures.

## Remote control

Message the AI, open films and follow exports from your phone. Films and chats stay on your PC, which has to be on with the app open.

1. Open PowerShell and run `winget install --id Cloudflare.cloudflared`. Choose **Yes** when Windows asks.
2. In the app, press **Remote control** (*Điều khiển từ xa*) in the sidebar and turn it on. Connecting takes about half a minute.
3. Press **Pair a phone** (*Ghép điện thoại*) and scan the code with your phone's camera. A code works once, for 5 minutes. Do not share it: a paired phone can give orders as if you were at the PC.

The app runs `cloudflared` itself, so no Cloudflare account is needed. The address changes each time the app starts, so scan a new code then. The traffic passes through Cloudflare's servers.

**Prefer not to install anything?** Choose **Sign up** instead: about 1 USD (26,000 VND) for 30 days, which also supports the author. You get an address that stays the same, so your phone stays paired. It is paid once by QR code and never renews by itself. The code only works with **Vietnamese bank apps**. This traffic passes through the author's server, which passes it on without storing it.

> [!WARNING]
> Do not run `cloudflared` on port 5190 yourself. That is the whole app, with your films and files. The app opens only a separate door for phones, on port 5196, which refuses anyone who has not paired.

## Updates

**Settings → Updates** (*Cập nhật*) shows your version, the latest one and what is new. When there is a new version, a card asks whether you want it: **Update** (*Cập nhật*) downloads it, **Later** (*Để sau*) hides the card until the next day. Nothing is downloaded before you press Update. It goes in the next time the app starts, so your work is never interrupted: quit from the system tray, then open the app again. Your films, chats and settings are not touched.

If an update cannot be installed, the app goes back to the version you had. This works for copies downloaded as a ZIP and opened with **Youtube Create**. With a Git clone, use `git pull`, `bun install` and `bun run build`. Changes you made to the app's own files are overwritten; the previous files are kept in `cap-nhat\cu` until the next update.

## App lock

Set a password first under **Settings → App lock** (*Khóa app*), then add your face and a Gmail address for password recovery. Gmail needs an [app password](https://myaccount.google.com/apppasswords), not your normal one.

The lock only stops people opening the app. It does **not encrypt** your films, and a clear photo of your face may fool the camera, so do not use it in place of the Windows lock.

## Folders

The app creates these in its main folder, and Git ignores them:

| Folder or file | Contents |
|---|---|
| `phim\` | One folder per film. Media sources and licences are listed in `assets\NGUON.txt` |
| `y-tuong\` | Idea chats, scripts and notes |
| `tro-ly\` | Kaori's memory, your reminders and your notes |
| `kho-do\` | Pictures and sounds to reuse in later films |
| `cai-dat.json` | App settings, without keys |

## Before you publish a video

- Open the source pages in `NGUON.txt` again and check their licences.
- Check dates, numbers and names. AI can still get them wrong.
- Declare AI-generated content when YouTube asks.
