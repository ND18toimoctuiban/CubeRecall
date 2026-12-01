# CubeRecall

CubeRecall là trang web tĩnh để học và luyện OLL, PLL, ZB Method, Cross và speedsolve 3×3.

## Tính năng

- Tra cứu 57 trường hợp OLL và 21 trường hợp PLL; tìm kiếm, lọc nhóm và xem công thức mirror.
- Học công thức bằng flashcard có hình và làm bài kiểm tra với câu hỏi, đáp án được xáo trộn.
- Khu ZB Method riêng gồm 472 case ZBLL, 302 case ZBLS và chế độ luyện nối ZBLS → ZBLL.
- Hình ZBLL hiển thị mặt U cùng hàng trên của bốn mặt bên; hình ZBLS và Full ZB hiển thị lưới sáu mặt. Hình được dựng tại chỗ từ trạng thái suy ra bằng công thức, không cần tải ảnh case riêng.
- ZBLL/ZBLS có lọc theo nhóm, tìm kiếm, flashcard, kiểm tra và tiến độ “Đã thuộc”. Có thể xem các công thức thay thế trong từng case.
- Mở một case để xem và sao chép chuỗi setup đưa cube đã giải về đúng trường hợp đó, giúp tập trực tiếp trên cube thật.
- Luyện Cross riêng theo sáu màu, tạo scramble, xem lời giải ngắn nhất sau khi mở hướng dẫn và dùng timer.
- Tạo scramble 3×3, xem trạng thái sáu mặt, lưu scramble và lưu hoặc bỏ thời gian từng lượt.

## Chạy trang web

Mở `index.html` bằng trình duyệt hoặc phục vụ các file trong thư mục này bằng một static web server. Trang không cần bước build hay backend.

Để xuất bản bằng GitHub Pages, tải các file runtime `index.html`, `styles.css`, `data.js` và `app.js` lên thư mục gốc repository. Nên tải cả README, patch notes và các file license trong gói để giữ hướng dẫn cùng ghi chú nguồn/giấy phép. Sau đó vào **Settings → Pages**, chọn nhánh `main` và thư mục `/(root)` làm nguồn xuất bản.

## Lưu dữ liệu

Tiến độ đã thuộc, lịch sử timer và scramble đã lưu nằm trong `localStorage` của trình duyệt. Dữ liệu không tự đồng bộ giữa các thiết bị hoặc trình duyệt.

## Cách đếm ZB

- ZBLL trong ứng dụng có 472 case, chia thành U, L, T, Pi, S, AS và H. Bộ này tách riêng 21 PLL giống cách SpeedCubeDB phân loại.
- Ghi chú Full ZB dùng cách đếm 493 ZBLL (gồm 21 PLL) + 302 ZBLS = 795 case.
- Chế độ Full ZB tạo một lượt ghép ngẫu nhiên ZBLS và ZBLL để luyện hai bước nối tiếp; 795 là tổng case của hai giai đoạn theo cách đếm nói trên, không phải một nhóm 795 công thức ZBLL.

## Nguồn tham khảo và ghi công

- [57 công thức OLL – RubikOnline.vn](https://rubikonline.vn/57-cong-thuc-oll-tao-mat-vang-cfop)
- [21 công thức PLL – RubikOnline.vn](https://rubikonline.vn/21-cong-thuc-pll-hoan-vi-tang-cuoi-cung-cfop)
- [Dữ liệu ZBLL/ZBLS – ZB Trainer](https://github.com/kraklo/zb-trainer). ZBLL algs ghi công Jabari Nuruddin, Justin Taylor và Tao Yu; ZBLS algs ghi công Chad Batten và Tao Yu.
- [SpeedCubeDB – danh mục 3×3](https://speedcubedb.com/a/3x3) và [ZBLL](https://speedcubedb.com/a/3x3/ZBLL) để tham khảo cách chia nhóm và cách đếm 472 case.

Code CubeRecall được phát hành theo MIT trong `LICENSE`. Bộ dữ liệu ZBLL/ZBLS được lấy từ [kraklo/zb-trainer](https://github.com/kraklo/zb-trainer), repo đó ghi giấy phép GPL-3.0; kèm nội dung giấy phép trong `LICENSE-ZB-DATA`. Nguồn của các công thức được ghi ở trên. MIT áp dụng cho code CubeRecall, không thay thế giấy phép của bộ dữ liệu bên thứ ba.
