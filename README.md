# 💍 Wedding Photo Curator (Ứng Dụng Chọn Ảnh Cưới Local)

Ứng dụng web chạy hoàn toàn **cục bộ (local offline)** trên máy tính của bạn, hỗ trợ duyệt hàng ngàn ảnh cưới dung lượng lớn, tạo cây thư mục con đa cấp, di chuyển ảnh trực quan và tự động ghi nhớ trạng thái **"Đã xem"** vào file JSON nội bộ.

---

## 🌟 Các Tính Năng Nổi Bật

1. **Hoạt động 100% Local & Lưu trữ bền bỉ:**
   - Đọc trực tiếp từ bộ nhớ máy tính (ổ cứng trong hoặc ổ cứng ngoài cắm qua USB).
   - Toàn bộ ảnh đã xem, danh sách yêu thích và ghi chú chỉnh sửa được lưu vào file:  
     `./data/viewed_state.json`.
   - **Tắt máy hoặc tắt ứng dụng mở lại:** Mọi trạng thái đã xem, thư mục đã phân loại vẫn được ghi nhớ trọn vẹn.

2. **Quản lý Thư mục Cha & Con (Nested Subfolders):**
   - Tạo thư mục con ngay bên trong bất kỳ thư mục nào (không giới hạn cấp độ).
   - Đổi tên, xoá thư mục linh hoạt.
   - Thao tác trên web sẽ đồng bộ trực tiếp thành thư mục thật trên máy tính của bạn.

3. **Di chuyển, Chọn Dải Ảnh (`Shift + Click`) & Gán Album Hàng Loạt:**
   - **Chọn một dải ảnh (`Shift + click`):** Chọn ảnh đầu rồi giữ `Shift` + nhấp vào ảnh cuối để chọn toàn bộ dải ảnh liền nhau theo thứ tự hiển thị (giữ nguyên các ảnh đã chọn trước đó).
   - **Kéo & Thả (Drag and Drop):** Kéo ảnh từ danh sách thả trực tiếp vào tên thư mục con ở thanh bên trái.
   - **Gom theo đánh dấu:** Một nút bấm chuyển toàn bộ ảnh **Yêu thích / Giữ lại / Cân nhắc / Bỏ qua** vào thư mục riêng (`Yeu_Thich`, `Giu_Lai`, `Can_Nhac`, `Bo_Qua` — đổi tên được) trong thư mục đang xem; ảnh nhiều đánh dấu vào nhóm ưu tiên cao hơn, có thể hoàn tác.
   - **Thao tác hàng loạt:** Chuyển thư mục, gán hoặc gỡ khỏi Album ảo, đánh giá `Giữ lại` / `Cân nhắc` / `Bỏ qua` cho nhiều ảnh cùng lúc.
   - **Hoàn tác an toàn (`Ctrl+Z` / `Cmd+Z` & Hoàn tác chuyển ảnh):** Hỗ trợ hoàn tác đánh giá, gắn album hàng loạt và hoàn tác lệnh di chuyển file vật lý về đúng thư mục gốc.
   - **Bảo toàn trạng thái:** Khi ảnh được chuyển vào thư mục con, trạng thái "Đã xem", đánh giá, album ảo, điểm duyệt và ghi chú tự động cập nhật sang đường dẫn mới.

4. **Đánh giá 3 Trạng Thái, Album Ảo (Chỉ Tiêu) & Duyệt Tiếp:**
   - Đánh giá nhanh **Giữ lại (`1`)**, **Cân nhắc (`2`)**, **Bỏ qua (`3`)** hoặc **Yêu thích (`F`)**.
   - Gắn ảnh vào nhiều **Album ảo** (`Ảnh cổng`, `Album cưới`, `Ảnh để bàn`, `Slide tiệc cưới` hoặc album tự tạo) kèm theo dõi chỉ tiêu số lượng (Quota).
   - Tự động lưu **Điểm duyệt (Review Checkpoint)** và vị trí cuộn để bấm **"Duyệt tiếp"** ngay tại ảnh đang xem dở.

5. **So Sánh Song Song (Side-by-Side) & Tìm Ảnh Trùng Theo Nội Dung:**
   - **So sánh linh hoạt & chọn ảnh trực tiếp:** Mở chế độ so sánh từ thanh công cụ, khi đang chọn 1, 2 hoặc nhiều ảnh; đổi trực tiếp **Ảnh A** / **Ảnh B** qua menu thả xuống hoặc dải thumbnail chọn ảnh (lọc theo *Tất cả*, *Đang chọn*, *Cùng loạt chụp*, *Giữ lại*, tìm tên ảnh), tích chọn ảnh ngay trong màn so sánh hoặc bấm **"Chỉ giữ A" / "Chỉ giữ B"** để chốt nhanh tấm đẹp nhất.
   - **Tìm ảnh trùng & gần giống:** Quét toàn bộ thư mục con để phát hiện **bản sao trùng hệt từng byte (SHA-256)** và **ảnh tương tự về mặt thị giác** (ảnh đã đổi tên, nén lại hoặc thu phóng nằm ở các thư mục khác nhau).
   - Mở từng nhóm để đối chiếu cạnh nhau (Side-by-side) hoặc bấm **"Chỉ giữ bản này"** để giữ bản tốt nhất và tự động đánh dấu bỏ qua các bản trùng còn lại.

6. **Sao Lưu & Khôi Phục Phiên Chọn Ảnh:**
   - Xuất file sao lưu `.json` chứa toàn bộ đánh giá, yêu thích, album ảo, chỉ tiêu, ghi chú retouch và điểm duyệt của bộ ảnh.
   - Xem trước đối chiếu và khôi phục an toàn khi chuyển bộ ảnh sang ổ cứng ngoài hoặc máy tính khác.

7. **Hiệu năng cao với ảnh nặng:**
   - Tích hợp công nghệ sinh thumbnail tự động (`sharp`), ảnh gốc 30MB-50MB vẫn duyệt mượt mà, không giật lag.

8. **Khoanh Vùng, Đánh Số & Xuất Gói Ảnh Gửi Studio / Thợ Retouch:**
   - Click trực tiếp lên vị trí bất kỳ trên ảnh (mặt, eo, váy, người phía sau...) để tạo các điểm khoanh số 1, 2, 3... và xuất **PDF Gửi Thợ**.
   - Xuất gói ảnh phân loại theo từng hạng mục (`01_Anh_Cong`, `02_Album_Cuoi`, ...) kèm biên bản ghi chú retouch và kiểm tra an toàn chống ghi đè ảnh gốc.

---

## 🚀 Cách Khởi Động Ứng Dụng

Mở Terminal tại thư mục dự án và chạy:

```bash
# Cách 1: Chạy script nhanh
./start.sh

# Hoặc Cách 2:
npm start
```

Sau đó mở trình duyệt và truy cập: **`http://localhost:3001`**

*(Nếu bạn muốn phát triển / sửa giao diện với hot-reload, chạy: `npm run dev`)*

---

## Chia sẻ qua Vercel khi máy đang chạy dev

Ảnh vẫn nằm trên máy bạn. Vercel chạy giao diện; Cloudflare Tunnel kết nối giao diện với máy chủ ảnh local. Người có link và nhập đúng mật khẩu có **đầy đủ quyền như chủ máy trong ứng dụng**, gồm sửa/chuyển ảnh, đổi thư mục ảnh, xuất/khôi phục dữ liệu và quản lý chia sẻ. Mọi người cùng thao tác trên dữ liệu của máy chủ.

### Thiết lập một lần

1. Cài thư viện local bằng `npm install` và `npm install --prefix client` nếu chưa cài.
2. Cài `cloudflared` theo [hướng dẫn Cloudflare](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/). Trên macOS có Homebrew: `brew install cloudflared`. Kiểm tra bằng `cloudflared --version`.
3. Import repository vào Vercel. Đặt **Root Directory** ở thư mục gốc dự án (không đặt là `client`). Cấu hình `vercel.json` đã có:
   - Install Command: `npm ci --prefix client --include=dev`
   - Build Command: `npm run build --prefix client`
   - Output Directory: `client/dist`
   - Rewrite các đường dẫn giao diện về `index.html`.
4. Sau khi deploy, lấy URL HTTPS của giao diện, ví dụ `https://ten-du-an.vercel.app`. Đảm bảo bản deploy cho phép người nhận mở trang; nếu bật Deployment Protection, họ vẫn cần quyền Vercel tương ứng.
5. Chạy `npm run dev`, mở `http://localhost:5173`, bấm **Chia sẻ**, nhập URL Vercel, chọn mật khẩu và **Lưu cài đặt**. Cài đặt chỉ lưu local tại `data/share_config.json`.

Không cần đặt `VITE_API_URL` cho tunnel tạm thời. Các thư mục `photos`, `data`, `.cache` và file `.env` được loại khỏi bản upload Vercel bằng `.vercelignore`.

### Lệnh deploy và chạy chia sẻ

```bash
# Deploy giao diện production lên Vercel
npm run deploy

# Chạy dev và tự bật chia sẻ
npm run share

# Deploy thành công rồi chạy dev và bật chia sẻ
npm run deploy:share
```

Lệnh `deploy` dùng [Vercel CLI](https://vercel.com/docs/cli/deploy) qua `npx`; lần đầu có thể yêu cầu cài CLI, đăng nhập và chọn/liên kết dự án. Chọn thư mục gốc hiện tại và giữ cấu hình build trong `vercel.json`. Thông tin liên kết `.vercel/` được bỏ qua bởi Git.

Sau lần deploy đầu, mở ứng dụng local → **Chia sẻ**, nhập URL Vercel do lệnh deploy trả về và lưu trước khi sao chép link mời. `deploy:share` chỉ chạy chia sẻ nếu deploy thành công; cài đặt URL Vercel đã lưu được dùng cho các lần sau.

### Mỗi lần chia sẻ

```bash
npm run dev:share
```

Mở ứng dụng local, bấm **Chia sẻ** → **Sao chép Link + Mật khẩu**, rồi tự gửi cho người nhận. Khách mở link Vercel này và nhập mật khẩu để vào ứng dụng; họ có đầy đủ công cụ và có thể đăng xuất bằng nút trên thanh đầu trang.

Nếu muốn dùng lệnh `npm run dev` thông thường, bật **Tự động bật chia sẻ mỗi khi khởi động** trong hộp thoại Chia sẻ rồi lưu. Bạn cũng có thể để chế độ này tắt và bấm **Bật chia sẻ ngay** khi cần.

Giữ máy và terminal chạy dev trong suốt phiên. `Ctrl+C`, thoát một tiến trình dev, tắt máy hoặc bấm **Tắt chia sẻ** sẽ ngắt các yêu cầu mới. Nếu tunnel bị ngắt, các phiên đăng nhập bị thu hồi; bật lại chia sẻ rồi gửi link mới. Ảnh đã được người nhận tải về không thể thu hồi.

Đường link Cloudflare Quick Tunnel có thể đổi mỗi lần chạy; vì vậy dùng link mời mới trong hộp thoại **Chia sẻ**, không chỉ gửi URL Vercel trống. Địa chỉ kết nối API hiển thị trong hộp thoại dùng để kết nối thủ công khi cần, không phải link mời chính. Quick Tunnel phù hợp cho phiên dev tạm thời; xem [tài liệu Cloudflare](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/).

Nếu không kết nối được, kiểm tra máy chủ còn chạy, `cloudflared` hoạt động, mật khẩu đúng và URL Vercel đã lưu khớp với trang khách đang mở. Khách chọn thư mục trên máy chủ qua trình duyệt thư mục trong ứng dụng; nút Finder chỉ dùng tại máy local.

Có thể đổi cổng backend bằng `PORT` và cổng giao diện bằng `VITE_DEV_PORT` trong `.env` tại thư mục gốc. Ví dụ `PORT=3002` và `VITE_DEV_PORT=5174`; proxy và tunnel sẽ dùng đúng cổng backend. Nếu cổng giao diện bận, dev báo lỗi thay vì tự đổi cổng.

Tham khảo cấu hình deploy: [Vite trên Vercel](https://vercel.com/docs/frameworks/frontend/vite).

---

## ⌨️ Phím Tắt Khi Xem Toàn Màn Hình (Lightbox)

| Phím | Chức năng |
| :--- | :--- |
| `←` hoặc `A` / `H` | Xem ảnh trước |
| `→` hoặc `D` / `L` | Xem ảnh tiếp theo |
| `V` | Bật / tắt trạng thái **Đã xem** |
| `F` | Đánh dấu **Yêu thích** |
| `R` | **Xoay ảnh 90°** theo chiều kim đồng hồ |
| `C` | **So sánh** ngay với ảnh kế tiếp (Side-by-side) |
| `M` | Mở hộp thoại chuyển thư mục |
| `1` – `9` | Chuyển ngay ảnh vào thư mục số 1, 2, 3... |
| `+` / `-` | Phóng to / Thu nhỏ ảnh |
| `0` | Trả về kích thước gốc |
| `Esc` | Đóng chế độ xem toàn màn hình |

Trong màn xem ảnh lớn còn có **dải ảnh nhỏ** ở đáy (bấm để nhảy tới ảnh, chấm màu là đánh giá) và nút **Tự ẩn thanh công cụ** để chỉ còn ảnh khi không dùng chuột.

## ⌨️ Phím Tắt Trên Lưới Ảnh

| Phím | Chức năng |
| :--- | :--- |
| `←` `→` `↑` `↓` / `Home` / `End` | Di chuyển giữa các ảnh |
| `1` / `2` / `3` | Giữ lại / Cân nhắc / Bỏ qua (tự sang ảnh kế) |
| `0` | Xoá đánh giá |
| `F` / `V` | Yêu thích / Đã xem |
| `Space` | Chọn ảnh · `Shift` + mũi tên để chọn thêm |
| `Enter` | Mở ảnh lớn |
| `Esc` | Bỏ chọn |
| `?` | Hiện bảng phím tắt |

Kéo ảnh thả vào **thư mục** ở thanh bên để chuyển ảnh, thả vào **album** để gắn album.

---

## 📁 Cấu Trúc Dự Án

```text
ProjectCuoi/
├── data/
│   ├── config.json         # Lưu đường dẫn thư mục ảnh hiện tại
│   └── viewed_state.json   # Lưu danh sách ảnh đã xem, favorite, note
├── photos/                 # Thư mục ảnh mặc định (có thể đổi đường dẫn trên giao diện)
├── server/                 # Backend Node.js Express (quản lý file, thumbnail, API)
├── client/                 # Frontend React + Tailwind CSS
├── start.sh                # Script khởi chạy 1-click
└── package.json
```
