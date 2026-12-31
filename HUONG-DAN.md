# Hướng dẫn sử dụng

[Read in English](GUIDE.md)

Cách cài nằm trong [README](README.vi.md). Trang này nói cách dùng app hằng ngày.

- [Mở và tắt app](#mở-và-tắt-app)
- [Các trang](#các-trang)
- [Nói gì với Kaori](#nói-gì-với-kaori)
- [Làm phim trong Studio](#làm-phim-trong-studio)
- [Lưu phim lên Drive và dọn máy](#lưu-phim-lên-drive-và-dọn-máy)
- [Kết nối Google Drive và YouTube](#kết-nối-google-drive-và-youtube)
- [Điều khiển từ xa](#điều-khiển-từ-xa)
- [Cập nhật](#cập-nhật)
- [Khóa app](#khóa-app)
- [Các thư mục](#các-thư-mục)
- [Trước khi đăng video](#trước-khi-đăng-video)

## Mở và tắt app

| Việc | Cách làm |
|---|---|
| Mở | Bấm đúp `Youtube Create.exe`, hoặc `chay-studio.bat` |
| Đóng cửa sổ | App vẫn chạy ở khay đồng hồ, AI làm tiếp. Bấm biểu tượng để mở lại |
| Tắt hẳn | Bấm chuột phải biểu tượng ở khay, chọn **Tắt hẳn** |

## Các trang

| Trang | Dùng để |
|---|---|
| **Thư ký Kaori** | Hỏi tình hình phim, giao việc, nhờ việc khác. Có thể khoanh một chỗ trên màn hình để hỏi, hoặc nói bằng giọng (cần app Windows) |
| **Trang chính** | Phim đang làm, ý tưởng gần đây, video mới xong |
| **Ý tưởng** | Lên ý tưởng và viết kịch bản. Bấm **Làm thành phim** để chuyển sang Studio |
| **Studio** | Dựng và xuất phim đang mở |
| **Video đã xong** | Xem lại video, mở phim gốc hoặc bản trên Drive |
| **Phân tích** | Chọn kênh và khoảng thời gian, bấm vào một video để thấy người xem bỏ đi ở đâu |
| **Nhắc nhở** | Thêm, sửa, đánh dấu xong. App nhắc theo ngày, không theo giờ |
| **Ghi chú** | Viết gì cũng được, app tự lưu, dòng đầu là tên. Tìm, ghim, xóa và hoàn tác được |
| **Cài đặt** | AI, hình và video, phong cách phim, giọng đọc, YouTube, Google Drive, khóa app |

## Nói gì với Kaori

- *"Có phim nào đang làm dở không?"*
- *"Chạy tiếp phim ... giúp mình."*
- *"Kênh nào đang có nhiều người xem hơn?"*
- *"Nhắc mình gói Claude gia hạn ngày 5 hằng tháng."*
- *"Đẩy phim ... lên Drive rồi dọn máy."*

Kaori không tự sửa phim mà giao việc cho AI của phim đó. Nhiều việc thì chạy lần lượt.

## Làm phim trong Studio

1. Bấm nút chat ở góc dưới bên phải và nói điều bạn muốn, bằng lời thường.
2. AI làm từng cảnh, tự kiểm lỗi rồi báo lại. Bạn xem phim ngay trong lúc nó làm.
3. Không ưng thì bấm **Hoàn tác** ở dòng thời gian, hoặc nói lại cho rõ hơn. Nên nói cả chỗ cần sửa, ví dụ *"giây 20 chữ nhỏ quá"*.
4. Xuất video khi đã ưng.

Khi bật **Phối hợp với nhau** trong Cài đặt, các AI tự nhờ nhau tạo ảnh, soát kịch bản và làm tiếp khi một bên hết hạn mức. App không tự gọi DeepSeek vì dịch vụ này tính tiền theo lượng dùng.

## Lưu phim lên Drive và dọn máy

Chỉ Kaori có lệnh làm việc này, và chỉ làm khi bạn yêu cầu.

1. Kaori đẩy cả dự án và video đã xuất lên Google Drive.
2. App so từng file với bản trên Drive.
3. Khớp hết thì app mới xóa ảnh, clip, âm thanh và video đã xuất trên máy. Kịch bản, cuộc chat và khung phim vẫn còn.

Thiếu file hoặc phim đã đổi sau khi đẩy thì app không xóa gì. Muốn sửa phim cũ, nhắn *"lấy phim ... về"*.

## Kết nối Google Drive và YouTube

Làm một lần, dùng chung cho cả hai:

1. [Tạo dự án mới](https://console.cloud.google.com/projectcreate) trên Google Cloud. Các link dưới đây phải mở đúng dự án này.
2. Bật [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com). Muốn xem số liệu kênh thì bật thêm [YouTube Data API](https://console.cloud.google.com/apis/library/youtube.googleapis.com), [YouTube Analytics API](https://console.cloud.google.com/apis/library/youtubeanalytics.googleapis.com) và [YouTube Reporting API](https://console.cloud.google.com/apis/library/youtubereporting.googleapis.com).
3. Vào [Google Auth Platform](https://console.cloud.google.com/auth/audience), chọn **External**, rồi bấm **Publish app**.
4. Vào [Clients](https://console.cloud.google.com/auth/clients), tạo client loại **Desktop app**.
5. Trong app, mở **Cài đặt → Google Drive**, dán Client ID và Client secret, bấm **Đăng nhập Google**.
6. Mở **Cài đặt → YouTube**, thêm từng kênh và tích đủ các ô Google hỏi.

App chỉ thấy các file do chính nó đưa lên Drive, và chỉ có quyền đọc số liệu YouTube.

## Điều khiển từ xa

Nhắn AI, mở phim và xem tiến độ xuất từ điện thoại. Phim và đoạn chat vẫn nằm trong máy; máy phải bật và app phải mở.

1. Mở PowerShell, chạy `winget install --id Cloudflare.cloudflared`. Chọn **Yes** khi Windows hỏi.
2. Trong app, bấm **Điều khiển từ xa** ở thanh bên rồi bật lên. Chờ khoảng nửa phút để nối.
3. Bấm **Ghép điện thoại** rồi quét mã bằng camera. Mã dùng một lần, trong 5 phút. Đừng gửi cho người khác, vì điện thoại đã ghép ra lệnh được như bạn ngồi trước máy.

App tự chạy `cloudflared`, không cần tài khoản Cloudflare. Địa chỉ đổi mỗi lần mở app nên lúc đó cần quét mã mới. Dữ liệu gửi qua lại sẽ đi qua máy chủ của Cloudflare.

**Không muốn cài gì?** Chọn **Đăng ký**: 26.000đ (khoảng 1 USD) cho 30 ngày, cũng là ủng hộ tác giả. Bạn có địa chỉ riêng cố định nên điện thoại không phải quét lại. Trả một lần bằng mã QR, không tự gia hạn, chỉ dùng được **app ngân hàng Việt Nam**. Dữ liệu gửi qua lại sẽ đi qua máy chủ của tác giả, máy chủ chỉ chuyển tiếp, không lưu.

> [!WARNING]
> Đừng tự chạy `cloudflared` với cổng 5190. Đó là cả app, có phim và file của bạn. App chỉ mở một cửa riêng cho điện thoại ở cổng 5196, máy chưa ghép thì không vào được.

## Cập nhật

**Cài đặt → Cập nhật** cho biết bản đang dùng, bản mới nhất và có gì mới. Khi có bản mới, app hiện bảng hỏi: **Cập nhật** thì tải về, **Để sau** thì hôm sau mới hỏi lại. Bạn chưa bấm Cập nhật thì app không tải gì. Bản mới thay vào lần mở sau để không cắt ngang việc đang làm: tắt hẳn ở khay hệ thống rồi mở lại. Phim, đoạn chat và cài đặt giữ nguyên.

Nếu cài không được, app tự quay về bản cũ. Tính năng này dành cho bản tải bằng file ZIP và mở bằng **Youtube Create**. Nếu dùng Git thì chạy `git pull`, `bun install` và `bun run build`. Nếu bạn tự sửa file của app thì bản mới sẽ ghi đè; file trước đó nằm trong `cap-nhat\cu` tới lần cập nhật sau.

## Khóa app

Đặt mật khẩu trước trong **Cài đặt → Khóa app**, rồi thêm khuôn mặt và Gmail để lấy lại mật khẩu. Gmail cần một [mật khẩu ứng dụng](https://myaccount.google.com/apppasswords), không phải mật khẩu Gmail thường.

Khóa chỉ chặn mở app, **không mã hóa** file phim. Ảnh chụp rõ mặt có thể đánh lừa camera, nên đừng dùng khóa này thay cho khóa Windows.

## Các thư mục

App tự tạo các thư mục này ở thư mục gốc, và Git bỏ qua chúng:

| Thư mục, file | Nội dung |
|---|---|
| `phim\` | Mỗi phim một thư mục. Nguồn và giấy phép hình ảnh nằm ở `assets\NGUON.txt` |
| `y-tuong\` | Các cuộc chat, kịch bản, ghi chú |
| `tro-ly\` | Trí nhớ của Kaori, danh sách nhắc nhở và ghi chú |
| `kho-do\` | Hình, âm thanh dùng lại được cho phim sau |
| `cai-dat.json` | Cài đặt của app, không chứa khóa |

## Trước khi đăng video

- Mở lại trang nguồn trong `NGUON.txt` để kiểm tra giấy phép.
- Kiểm tra ngày tháng, con số và tên riêng. AI vẫn có thể sai.
- Khai báo nội dung do AI tạo khi YouTube hỏi.
