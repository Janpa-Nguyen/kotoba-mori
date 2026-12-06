# Kotoba Mori v20 — Báo cáo kiểm thử

Môi trường: Chromium headless + Python Playwright. Các bộ kiểm thử nạp HTML/CSS/JS của bản build với LocalStorage mô phỏng; không sử dụng dữ liệu cá nhân thật. Ảnh chụp được tạo từ các màn hình chạy thực tế, với dữ liệu mẫu/giả lập.

| Bộ kiểm thử | Kết quả |
|---|---|
| science_v20.py | PASS: 142 thẻ mẫu, Sora, chọn nhóm 10 từ, intro, gợi nhớ không lựa chọn, 3/6 khi đủ thẻ, giữ phiên qua remount, xem thẻ trước không ghi điểm, ngữ cảnh, kiểm tra đủ 10 thẻ, thống kê kết quả |
| science_v20.py | PASS: công thức FSRS fixture ban đầu, lịch không kéo dài nhiều lần cùng ngày, đúng nhận diện không tự kéo dài lịch, sai nhận diện đến hạn, phép đo 7–29 và >=30 ngày, lần tiếp xúc làm mất điều kiện đo |
| science_v20.py | PASS: kiểm tra trễ có mục tiêu sau khoảng nghỉ giả lập 8 ngày, mở bài và ghi kết quả tự nhập hợp lệ |
| science_v20.py | PASS: đọc bản sao lưu kiểu v16 không tự sửa ngày đến hạn/lượt ôn/lịch sử; bố cục 390 px không tràn ngang; không phát hiện JS page error trong bộ test |
| navigation_v16.py | PASS: xáo thẻ ổn định, điều hướng lịch sử chỉ đọc, lặp đúng 3/6 nếu còn đủ thẻ, học gộp, kiểm tra lại, Flow/Adaptive khôi phục, mobile |
| smoke.py | PASS: adaptive, sổ lỗi, toolkit, analytics, themes, import, Flow 5 giai đoạn, Practice Lab, Flashcard cũ |
| sky_v15.py | PASS: Sora migration, bốn theme trời, lưu chế độ sáng/tối thủ công, motion, ambient, theme cũ, bố cục mobile |
| Kiểm tra cú pháp JS | PASS (Node --check) |

Sau thay đổi cuối về nút kiểm tra trễ, nhãn và validation phiên học, đã chạy lại bộ v20. Các bộ hồi quy được chạy trước các thay đổi nhỏ cuối; xem hướng dẫn tests/README.md để tái lập.

Giới hạn: chưa xác nhận trên hosting/PWA thật, không có kiểm thử giọng Nhật thật, không chấm phát âm; bài nghe dùng đường bỏ qua khi thiếu giọng. Không kiểm thử mọi tập dữ liệu tùy chỉnh hay mọi thiết bị. FSRS chỉ có kiểm thử công thức/chính sách cục bộ, không xác nhận tương đương Anki toàn bộ. Chưa thực hiện nghiên cứu người học 1/7/30 ngày.
