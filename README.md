# Youtube Create

App Windows làm phim YouTube bằng AI, chạy trên máy của bạn. Giao diện tiếng Việt.
Bạn chat để lên ý tưởng, AI viết kịch bản, tạo ảnh, đọc lời, dựng phim trên dòng thời gian rồi xuất video.

*A Vietnamese desktop studio for making YouTube videos with AI agents, built on [HyperFrames](https://github.com/heygen-com/hyperframes).*

## Có gì

- **Thư ký Kaori**: nắm tình hình mọi phim, giao việc cho AI từng phim, đẩy phim lên Google Drive rồi dọn máy.
- **Nhiều AI**: Claude, Codex, Gemini, DeepSeek. Có thể tự gọi nhau khi một bên sắp hết hạn mức.
- **Ý tưởng và Studio**: từ cuộc chat thành phim, dựng cảnh, phụ đề, âm thanh, xuất MP4.
- **Giọng đọc**: ElevenLabs, hoặc Kokoro chạy miễn phí trên máy.
- **Phân tích YouTube**: chọn kênh, xem lượt xem từng ngày và chỗ người xem bỏ đi. Chỉ đọc số liệu.
- **Nhắc nhở**: gói sắp gia hạn, việc theo tuần, tháng, năm.
- **Điều khiển từ xa** bằng điện thoại và **khóa app** bằng mật khẩu hoặc khuôn mặt.

## Cần có

- Windows 10 hoặc 11, Google Chrome
- [Node.js](https://nodejs.org) 22.19 trở lên, [Bun](https://bun.sh), [FFmpeg](https://ffmpeg.org) trong PATH
- Ít nhất một AI đã đăng nhập trên máy, ví dụ [Claude Code](https://claude.com/claude-code)

## Cài

```bat
git clone https://github.com/LOC-DEV71/Youtube-Studio-Agents.git
cd Youtube-Studio-Agents\hyperframes
bun install
bun run build
cd ..
chay-studio.bat
```

Muốn có app cửa sổ riêng: chạy `hyperframes\app-windows\dong-goi.bat`, file `Youtube Create.exe` sẽ nằm ở thư mục gốc.

Cách dùng từng trang: xem [HUONG-DAN.txt](HUONG-DAN.txt).

## Khóa và dữ liệu riêng

Repo này không kèm khóa nào. Bạn nhập khóa của mình trong trang **Cài đặt** của app.
Phim, cuộc chat và cài đặt nằm trên máy bạn, đã được loại trong `.gitignore`.

## Mã nguồn

| Thư mục | Nội dung |
|---|---|
| `hyperframes/packages/studio` | Giao diện và máy chủ của app. Phần AI nằm ở `vite.agent*` và `src/components/agent` |
| `hyperframes/packages/studio/src/i18n/vi.txt` | Bản dịch tiếng Việt |
| `hyperframes/app-windows` | Cửa sổ Windows (C#, WebView2) |
| `tien-ich` | Bộ kỹ năng thêm cho AI |
| `khuon-mat` | Mô hình nhận khuôn mặt, chạy trên máy |

## Giấy phép

Dựa trên [HyperFrames](https://github.com/heygen-com/hyperframes) của HeyGen, giấy phép [Apache 2.0](LICENSE), bản gốc `43b7246`.
Đã sửa: dịch tiếng Việt, đổi giao diện, chạy không cần máy chủ của HeyGen, thêm các phần kể trên, và lược bỏ tài liệu cùng bộ kiểm thử lớn của bản gốc.
Thành phần khác giữ giấy phép riêng, nằm cạnh mã của nó. Đây không phải sản phẩm chính thức của HeyGen.
Tên và logo của các hãng thuộc về chủ sở hữu.
