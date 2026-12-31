<div align="center">

# Youtube Create

**Xưởng làm phim YouTube bằng AI, chạy ngay trên máy Windows của bạn.**

Từ một câu chat đến video hoàn chỉnh: ý tưởng, kịch bản, hình ảnh, giọng đọc, dựng phim, xuất MP4.

<a href="https://github.com/LOC-DEV71/Youtube-Studio-Agents/archive/refs/heads/main.zip"><img src="images/tai-windows.svg" alt="Tải về cho Windows 10 và 11" width="340"></a>
<a href="https://loc-dev71.github.io/Youtube-Studio-Agents/"><img src="images/dung-thu.svg" alt="Dùng thử giao diện ngay trên trình duyệt" width="340"></a>

Giải nén, bấm đúp <b>INSTALL.bat</b>, app tự cài phần còn lại.<br>
Hoặc xem thử giao diện trên trình duyệt trước, bằng tiếng Việt hoặc tiếng Anh. Bản dùng thử có dữ liệu mẫu, không cần tài khoản.

![Windows 10 | 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4)
![Node.js 22.19+](https://img.shields.io/badge/Node.js-22.19%2B-339933)
![Bun](https://img.shields.io/badge/Bun-workspace-000000)
![License Apache 2.0](https://img.shields.io/badge/License-Apache%202.0-blue)

[English](README.md) · **Tiếng Việt**

[Cài đặt](#cài-đặt) · [Làm phim đầu tiên](#làm-phim-đầu-tiên) · [Cấu hình](#cấu-hình) · [Xử lý sự cố](#xử-lý-sự-cố) · [Hướng dẫn sử dụng](HUONG-DAN.md)

<img src="images/kaori.png" alt="Trang Thư ký Kaori" width="900">

</div>

## Tính năng

| | |
|---|---|
| **Thư ký Kaori** | Nắm tình hình mọi phim, giao việc cho AI của từng phim, trả lời câu hỏi, ghi nhớ thói quen của bạn |
| **Nhiều AI phối hợp** | Claude, Codex và Gemini tự gọi nhau khi một bên sắp hết hạn mức. DeepSeek chỉ chạy khi bạn chọn |
| **Studio** | Dòng thời gian, xem trước, phụ đề, âm thanh, 3D, kiểm lỗi tự động, xuất MP4 |
| **Giọng đọc** | ElevenLabs, hoặc Kokoro miễn phí chạy trên máy |
| **Kho hình và âm thanh** | Wikimedia Commons, NASA, Internet Archive, Google Flow, Freesound (chỉ CC0). Nguồn và giấy phép được ghi lại |
| **Phân tích YouTube** | Nhiều kênh, lượt xem từng ngày, chỗ người xem bỏ đi. Chỉ đọc, không đăng hay sửa gì |
| **Google Drive** | Lưu phim đã xong, so từng file rồi mới dọn máy, lấy về khi cần |
| **Nhắc nhở** | Gói sắp gia hạn và việc lặp theo tuần, tháng, năm, có thông báo Windows |
| **Ghi chú** | Viết tới đâu lưu tới đó, tìm và ghim được. Kaori đọc và ghi giúp được |
| **Điều khiển từ xa** | Nhắn AI và theo dõi tiến độ từ điện thoại |
| **Khóa app** | Mật khẩu và khuôn mặt, nhận diện ngay trên máy |
| **Cập nhật** | Báo khi repo này có bản mới. Bấm **Cập nhật** thì app tải về rồi thay vào lần mở sau |

<table>
<tr>
<td><img src="images/analytics.png" alt="Trang Phân tích với số liệu mẫu"></td>
<td><img src="images/reminders.png" alt="Trang Nhắc nhở với dữ liệu mẫu"></td>
</tr>
<tr>
<td align="center">Phân tích kênh (số liệu mẫu)</td>
<td align="center">Nhắc nhở (dữ liệu mẫu)</td>
</tr>
</table>

## Cài đặt

1. [**Tải file ZIP**](https://github.com/LOC-DEV71/Youtube-Studio-Agents/archive/refs/heads/main.zip) rồi giải nén vào thư mục ngắn, ví dụ `C:\YoutubeCreate`.
2. Bấm đúp **`INSTALL.bat`**.
3. Mở app bằng biểu tượng **Youtube Create** ngoài Desktop.

Bộ cài tự thêm Node.js, Bun, FFmpeg và Google Chrome nếu máy chưa có (qua `winget`), tải thư viện, build app và tạo lối tắt. Cần mạng Internet và mất vài phút. Chạy lại được nếu giữa chừng bị lỗi.

> [!NOTE]
> Windows có thể hiện cảnh báo với file tải từ mạng. Bộ cài chưa có chữ ký số, bạn có thể đọc trước nội dung trong [`install.ps1`](install.ps1). Đừng chuyển hay xóa thư mục sau khi cài, vì app chạy từ đó.

### Kết nối AI

App cần **ít nhất một AI**:

| AI | Cách kết nối |
|---|---|
| Claude | Cài [Claude Code](https://claude.com/claude-code), chạy `claude` và đăng nhập |
| Codex | Cài [Codex CLI](https://github.com/openai/codex), chạy `codex` và đăng nhập |
| Gemini | Cài [Antigravity](https://antigravity.google/download) kèm lệnh `agy`, chạy `agy` và đăng nhập |
| DeepSeek | Cài Claude Code (không cần đăng nhập), rồi nhập khóa API trong app. Tính tiền theo lượng dùng |

App dùng tài khoản đã đăng nhập trên máy, nên hạn mức và chi phí tính theo gói AI của bạn.

### Cài thủ công

<details>
<summary>Dành cho người quen dùng dòng lệnh</summary>

| Phần mềm | Dùng để | Cài bằng PowerShell |
|---|---|---|
| Git | Tải mã nguồn | `winget install Git.Git` |
| Node.js 22.19 trở lên | Chạy app | `winget install OpenJS.NodeJS.LTS` |
| Bun | Cài thư viện, build | `winget install Oven-sh.Bun` |
| FFmpeg | Xử lý video, âm thanh | `winget install Gyan.FFmpeg` |
| Google Chrome | Xem trước, xuất phim | `winget install Google.Chrome` |

Mở một cửa sổ PowerShell **mới** sau khi cài các phần mềm trên, rồi chạy:

```powershell
git clone https://github.com/LOC-DEV71/Youtube-Studio-Agents.git
cd Youtube-Studio-Agents\hyperframes
bun install
bun run build
cd ..
.\hyperframes\app-windows\dong-goi.bat
& ".\Youtube Create.exe"
```

Muốn chạy trong trình duyệt và xem nhật ký lỗi, dùng `.\chay-studio.bat`. App mở tại `http://127.0.0.1:5190`.

</details>

### Giọng đọc miễn phí Kokoro (tùy chọn)

```powershell
winget install astral-sh.uv
uv venv giong-doc
uv pip install --python giong-doc kokoro-onnx soundfile
```

Kokoro chưa đọc được tiếng Việt. Phim tiếng Việt hãy dùng ElevenLabs.

## Làm phim đầu tiên

1. Mở **Cài đặt**, chọn AI và giọng đọc.
2. Vào **Ý tưởng**, kể phim bạn muốn làm. Ví dụ: *"Phim 2 phút về một ngày ở thời tiền sử, kiểu cắt giấy"*.
3. Ưng kịch bản thì bấm **Làm thành phim**.
4. Trong **Studio**, xem phim lớn dần từng cảnh. Muốn sửa thì nhắn cho AI bằng lời thường.
5. Xuất video, rồi xem lại ở **Video đã xong**.

Cách dùng từng trang nằm trong [HUONG-DAN.md](HUONG-DAN.md).

## Cấu hình

Mọi khóa được nhập trong trang **Cài đặt** của app, không cần sửa mã nguồn. Tất cả đều tùy chọn, cần gì thì cài nấy.

| Mục trong Cài đặt | Dịch vụ | Mở link để lấy | Rồi làm gì trong app |
|---|---|---|---|
| **Trợ lý AI** | DeepSeek | [Tạo khóa API](https://platform.deepseek.com/api_keys) · [Nạp tiền](https://platform.deepseek.com/top_up) | Dán khóa |
| **Ảnh và video** | Google Flow | [Mở Flow](https://labs.google/fx/tools/flow) · [Tiện ích Claude in Chrome](https://claude.com/chrome) | Nhập email của hồ sơ Chrome đã đăng nhập Flow |
| **Ảnh và video** | Freesound | [Mở Freesound](https://freesound.org/) | Nhập email của hồ sơ Chrome đã đăng nhập Freesound |
| **Giọng đọc** | ElevenLabs | [Tạo khóa API](https://elevenlabs.io/app/developers/api-keys) · [Thư viện giọng](https://elevenlabs.io/app/voice-library) | Dán khóa, chọn model và giọng |
| **Google Drive** | Google Cloud | [Tạo dự án](https://console.cloud.google.com/projectcreate) · [Bật Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com) · [Publish app](https://console.cloud.google.com/auth/audience) · [Tạo client Desktop app](https://console.cloud.google.com/auth/clients) | Dán Client ID và Client secret, đăng nhập Google |
| **YouTube** | Google Cloud | Bật [Data API](https://console.cloud.google.com/apis/library/youtube.googleapis.com) · [Analytics API](https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com) · [Reporting API](https://console.cloud.google.com/apis/library/youtubereporting.googleapis.com) | Thêm từng kênh, dùng chung mã với Google Drive |
| **Khóa app** | Gmail | [Tạo mật khẩu ứng dụng](https://myaccount.google.com/apppasswords) (cần bật xác minh 2 bước) | Dán vào để lấy lại mật khẩu qua Gmail |

Các bước chi tiết cho Google nằm trong [HUONG-DAN.md](HUONG-DAN.md#kết-nối-google-drive-và-youtube).

**Điều khiển từ xa** dùng miễn phí với Cloudflare, không cần tài khoản. Chạy `winget install --id Cloudflare.cloudflared`, bấm **Điều khiển từ xa** ở thanh bên, bật lên rồi quét mã bằng điện thoại. [Cách hoạt động](HUONG-DAN.md#điều-khiển-từ-xa)

### Quyền riêng tư

- Phim, cuộc chat và cài đặt nằm trên máy bạn, khóa nằm trong `%USERPROFILE%\.studio-lam-phim`. Tất cả đều không thuộc repo.
- App không gửi thống kê sử dụng về HeyGen hay tác giả.
- App hỏi GitHub vài lần mỗi ngày xem có bản mới không. Bạn bấm **Cập nhật** thì mới tải.
- Nội dung bạn chat được gửi tới hãng AI bạn chọn. Dịch vụ khác chỉ được gọi khi bạn dùng tới.
- Các trợ lý AI chạy lệnh thật trên máy. Chỉ mở những phim bạn tin nguồn gốc.

## Xử lý sự cố

| Hiện tượng | Cách xử lý |
|---|---|
| Không nhận ra lệnh `bun`, `node` hoặc `ffmpeg` | Đóng PowerShell rồi mở cửa sổ mới |
| `bun run build` báo lỗi | Chạy lại `bun install` trong thư mục `hyperframes`, rồi build lại |
| `INSTALL.bat` báo chưa có winget | Cài **App Installer** trong Microsoft Store rồi chạy lại |
| App không mở | Chạy `chay-studio.bat` để đọc lỗi. Kiểm tra cổng 5190 có bị chương trình khác chiếm không |
| AI báo chưa đăng nhập | Mở PowerShell, chạy `claude`, `codex` hoặc `agy` và đăng nhập lại |
| Google báo `access_denied` | Trong Google Auth Platform, chuyển ứng dụng sang **Publish app** |
| Google báo `redirect_uri_mismatch` | Tạo lại OAuth client, chọn loại **Desktop app** |
| Biểu đồ YouTube còn trống | YouTube đếm chậm 2 đến 3 ngày. Số bấm thumbnail có sau khi nối kênh 1 đến 2 ngày |
| Quên mật khẩu khóa app | Xóa `lock.json` trong `%USERPROFILE%\.studio-lam-phim` |

## Dành cho người phát triển

```text
Youtube-Studio-Agents
├─ INSTALL.bat, install.ps1     Bộ cài một lần bấm
├─ cap-nhat.ps1                 Cài bản cập nhật đã tải
├─ chay-studio.bat              Chạy app trong trình duyệt
├─ docs                         Bản dùng thử, dựng từ packages/studio/demo
├─ hyperframes
│  ├─ app-windows               Cửa sổ Windows (C#, WebView2)
│  ├─ packages/studio
│  │  ├─ vite.agent*            Máy chủ: AI, Drive, YouTube, khóa app
│  │  ├─ src/components/agent   Giao diện các trang
│  │  ├─ demo                   Dữ liệu mẫu và chữ tiếng Anh của bản dùng thử
│  │  └─ src/i18n/vi.txt        Bản dịch tiếng Việt
│  ├─ registry, skills          Khối dựng sẵn và kỹ năng của HyperFrames
│  └─ packages/*                Lõi, trình phát, bộ xuất phim
├─ tien-ich                     Kỹ năng làm phim thêm cho AI
└─ khuon-mat                    Mô hình nhận khuôn mặt
```

Kiểm tra trước khi gửi thay đổi, chạy trong `hyperframes\packages\studio`:

```powershell
bun x tsc --noEmit
bun x vitest run vite.agent src/components/agent src/i18n src/styles
```

Dựng lại bản dùng thử: chạy `bun packages/studio/demo/build.mjs` trong `hyperframes`.

Sửa giao diện thì app tự cập nhật. Sửa `vite.agent*` thì máy chủ khởi động lại, đừng làm khi AI đang chạy.
Báo lỗi tại [Issues](https://github.com/LOC-DEV71/Youtube-Studio-Agents/issues), kèm các bước gặp lỗi. Nhớ xóa khóa và email khỏi ảnh chụp.

## Giấy phép và ghi công

Phát hành theo [Apache License 2.0](LICENSE), dựa trên [HyperFrames](https://github.com/heygen-com/hyperframes) của HeyGen (commit `43b7246`).

Những thay đổi chính: giao diện tiếng Việt, các trang và trợ lý kể trên, app Windows, chạy không cần tài khoản HeyGen, lược bỏ tài liệu và bộ kiểm thử hồi quy của bản gốc.

Đây không phải sản phẩm chính thức của HeyGen. Thành phần của bên thứ ba giữ giấy phép riêng, xem [CREDITS.md](hyperframes/CREDITS.md) và các file giấy phép đi kèm. Tên và logo của các hãng thuộc về chủ sở hữu.
