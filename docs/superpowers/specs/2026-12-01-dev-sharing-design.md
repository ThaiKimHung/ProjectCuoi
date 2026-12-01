# Chia sẻ bộ ảnh qua Vercel khi máy đang chạy dev

Trạng thái: người dùng đã yêu cầu triển khai, cập nhật quyền khách theo xác nhận ngày 2026-12-01.

## Mục đích và phạm vi

Người dùng chạy ứng dụng trên máy có bộ ảnh và gửi một link cho người khác xem qua Internet. Ảnh và trạng thái vẫn nằm trên máy chủ local. Khi dừng dev, tắt chia sẻ hoặc tắt máy, các yêu cầu mới từ khách không còn truy cập được bộ ảnh. Những ảnh khách đã tải về không thể thu hồi.

Vercel chỉ chứa giao diện React đã build. Không tải ảnh cá nhân, dữ liệu local hoặc mật khẩu lên bản deploy.

## Các cách triển khai

1. **Giao diện Vercel + Cloudflare Tunnel tới API local (đề xuất):** đáp ứng yêu cầu dùng Vercel, giữ bộ ảnh trên máy người dùng và không cần lưu trữ cloud. Máy người dùng phải có Internet và đang chạy dev.
2. **Chia sẻ trực tiếp giao diện qua tunnel:** ít bước deploy hơn, nhưng không dùng giao diện Vercel như yêu cầu ban đầu. Không chọn làm luồng chính.
3. **Đưa cả ảnh và máy chủ lên cloud:** khách xem được khi tắt máy, nhưng cần dịch vụ lưu trữ và thay đổi kiến trúc. Không thuộc nhu cầu người dùng đã xác nhận.

Người dùng đã chọn thời gian truy cập chỉ khi máy đang chạy dev; cách 1 là đề xuất kỹ thuật dựa trên yêu cầu Vercel ban đầu.

## Luồng sử dụng

1. Deploy giao diện lên Vercel một lần bằng cấu hình tại thư mục gốc dự án.
2. Trên ứng dụng local, chủ máy nhập URL Vercel và lưu cài đặt chia sẻ.
3. Bật tùy chọn tự chia sẻ khi chạy dev, hoặc chạy lệnh chia sẻ riêng. Giữ nguyên khả năng chạy dev thông thường khi chưa cấu hình chia sẻ.
4. Ứng dụng tạo tunnel tới API local và hiển thị link Vercel có thông tin kết nối tới tunnel. Không đưa mật khẩu hoặc token đăng nhập vào link mời.
5. Khách mở link, nhập mật khẩu rồi xem bộ ảnh đang được chủ máy chọn.
6. Chủ máy có thể dừng chia sẻ, đổi mật khẩu hoặc đăng xuất tất cả khách. Khi khởi động lại, dùng link mời mới nếu Cloudflare cấp địa chỉ tunnel mới.

## Quyền truy cập đã xác nhận

Khách nhập đúng mật khẩu có đầy đủ quyền trong ứng dụng như chủ máy: xem/chọn ảnh, sửa trạng thái, ghi chú, album, sửa/di chuyển thư mục và ảnh, đổi bộ ảnh, xuất/khôi phục dữ liệu và quản lý chia sẻ. Không xây dựng chế độ chỉ xem.

API chỉ mở những quyền này sau khi xác thực; trạng thái chia sẻ khi chưa đăng nhập không được lộ mật khẩu/cấu hình. Chủ máy dùng localhost vẫn truy cập được khi chia sẻ tắt. Finder là hộp thoại hệ điều hành của máy chủ, nên khách từ xa chọn thư mục qua trình duyệt thư mục có sẵn thay vì gọi Finder.

## Các phần triển khai

- Tận dụng các thay đổi chia sẻ đang có; không ghi đè hoặc bỏ các thay đổi hiện tại.
- Chuyển tunnel tới API local thay vì phụ thuộc cổng Vite; địa chỉ backend trong cấu hình dev cần nhất quán.
- Hoàn thiện khởi động, dừng và xử lý tunnel bị lỗi; không để tunnel cũ hoạt động sau khi dừng dev.
- Hoàn thiện cổng đăng nhập, thông báo máy chủ ngắt kết nối và quyền khách.
- Giữ thông tin xác thực riêng cho phiên trình duyệt; ảnh riêng tư không được đánh dấu cache công khai.
- Bổ sung hướng dẫn cài cloudflared, deploy Vercel và gửi link mời.

## Kiểm chứng

Kiểm thử đăng nhập, quyền khách/chủ máy, thu hồi phiên, chặn truy cập khi tắt chia sẻ, vòng đời tunnel và URL kết nối phía client. Chạy test phù hợp và build giao diện. Kiểm tra kết nối thật cần một phiên tunnel và URL Vercel thực; không tự nhận đã deploy hoặc đã kiểm tra qua Internet khi chưa thực hiện.

## Hiện trạng đã kiểm tra

Ngày 2026-12-01: đã kiểm thử quyền đầy đủ của khách qua HTTP, xác thực/thu hồi phiên, cache ảnh, khởi tạo/hủy/dừng tunnel và lệnh dev. Đã kiểm tra trên trình duyệt bằng ảnh mẫu và proxy loopback mô phỏng tunnel: đăng nhập, sửa trạng thái ảnh, quản lý chia sẻ, đăng xuất/đăng nhập lại tải ảnh mới, thu hồi phiên và nút thử kết nối lại. Chưa kiểm tra kết nối Vercel–Cloudflare thực qua Internet; chưa tìm thấy thông tin dự án Vercel đã liên kết.
