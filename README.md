# Kotoba Mori v20 — Science-Based Japanese Learning

## Website và bản Windows tự cập nhật

- Website/PWA: [janpa-nguyen.github.io/kotoba-mori](https://janpa-nguyen.github.io/kotoba-mori/) (cần bật GitHub Pages và workflow triển khai thành công).
- [Tải bản Windows mới nhất](https://github.com/Janpa-Nguyen/kotoba-mori/releases/latest): chọn `kotoba-mori-windows.zip`, giải nén rồi chạy `start.bat`. Cần Python 3.10+; không cần Git hoặc thư viện bổ sung.
- Website tải bản mới khi trực tuyến, không tự tải lại giữa phiên. Hoàn thành/lưu phiên rồi bấm **Cập nhật và tải lại**, hoặc đóng mọi tab ứng dụng rồi mở lại. Lần đầu cần mạng và tải đầy đủ để dùng offline; trình duyệt có thể xóa cache khi thiếu dung lượng.
- Bản Windows kiểm tra GitHub Releases mỗi lần chạy launcher. Mạng lỗi/bản tải sai checksum → giữ bản cục bộ. Đóng mọi tab Kotoba Mori và cửa sổ launcher trước khi mở lại để cập nhật. Giữ nguyên `http://127.0.0.1:8765/` và cùng hồ sơ trình duyệt để giữ dữ liệu.
- ZIP tải qua **Code → Download ZIP**, mở file HTML trực tiếp, hoặc chạy máy chủ tĩnh thủ công không có cơ chế cập nhật cục bộ của launcher. Dùng gói Releases và `start.bat` để tự cập nhật.
- Cập nhật mã ứng dụng **không đồng bộ dữ liệu học** giữa thiết bị, website và localhost. Luôn sao lưu JSON trước khi chuyển địa chỉ/cách chạy.

Chi tiết cài đặt, phát hành, khôi phục và giới hạn: [docs/UPDATES.md](docs/UPDATES.md).

## Sử dụng

1. Ở v16, dùng chức năng sao lưu dữ liệu để xuất JSON. Giữ file gốc an toàn.
2. Giải nén bản v20, mở `dist/index.html` bằng trình duyệt. Nếu trình duyệt hạn chế lưu trữ khi mở file trực tiếp, chạy một máy chủ tĩnh (ví dụ `python -m http.server 8000` trong `dist`) rồi truy cập `http://localhost:8000`.
3. Nếu dữ liệu cũ chưa xuất hiện, vào Cài đặt → Nhập / sao lưu dữ liệu để khôi phục JSON v16. Không xóa bản cũ trước khi kiểm tra số thẻ và lịch ôn.
4. Học hôm nay → chọn bộ thẻ, giới hạn từ mới/thẻ ôn, thứ tự Ngẫu nhiên → Bắt đầu học.

Website tĩnh, không cần API/backend. Mỗi origin/thư mục trình duyệt có thể có vùng lưu trữ khác nhau. Dữ liệu thật của người dùng không nằm trong gói phát hành. 142 thẻ mẫu vẫn được giữ; người dùng có thể nhập thư viện riêng. Giữ khóa dữ liệu `kotoba-mori-v1` và các trường v16; lần mở đầu không tự sửa lịch ôn cũ. Khi học, các kết quả mới cập nhật hệ thống lịch ôn chung.

## Luồng học chính

- Tự động ưu tiên thẻ cần ôn, hạn chế từ mới khi tồn đọng nhiều thẻ; giới hạn tính theo phiên, không phải hạn mức cả ngày. Khi chọn mọi bộ, từ mới được giới thiệu theo từng bộ, các thẻ ôn được trộn tích lũy. Có thể chọn nhiều bộ để học gộp.
- Làm quen thẻ mới; ưu tiên câu hỏi tự nhập (nghĩa, cách đọc, chữ Nhật, ngữ pháp), hoặc tự gợi nhớ và tự đánh giá. Nhập đáp án tương đương chỉ được tự chấm nếu nằm trong danh sách chấp nhận; nếu khác cách diễn đạt, dùng tự đối chiếu, không coi đó là kết quả tự nhập đúng.
- Xáo trộn ổn định, xem thẻ trước không ghi điểm lần nữa, lưu phiên học dở. Thẻ sai/khó lặp sau 3/6 câu khác nếu hàng đợi đủ dài, tối đa 2 lần chèn lại mỗi thẻ trong vòng luyện. Có thể xáo lại các thẻ chưa học; không làm xê dịch vị trí lặp đã hẹn.
- Sau luyện, kiểm tra toàn bộ thẻ đã chọn trong phiên, kể cả thẻ đúng. Nút kiểm tra tích lũy toàn bộ phạm vi đã chọn không giới hạn số thẻ. Có thể ôn riêng nhóm sai.
- 8 tình huống sơ cấp do dự án tự biên soạn: đọc hiểu, nghe, ngữ pháp, tự tạo câu, đọc thành tiếng. Bài phù hợp có thể được gợi ý giữa phiên; cũng có thể mở riêng. Phần nghe dùng giọng tiếng Nhật của hệ điều hành/trình duyệt, nếu có. Nói, viết câu mở và độ trôi chảy tự đánh giá, không có nhận dạng giọng nói hoặc AI chấm bài.
- Tiến độ tách kết quả tự nhập, nhận diện, tự đánh giá và kết quả ngữ cảnh. Chỉ tính phép đo trễ 7–29 hoặc >=30 ngày nếu từng nhập đúng cùng kỹ năng và có khoảng nghỉ phù hợp tính từ lần tiếp xúc đã ghi nhận. Nút kiểm tra trí nhớ chọn các thẻ đủ điều kiện trong phạm vi đã chọn; không yêu cầu trì hoãn việc ôn. Không có dữ liệu thì hiển thị “Chưa đo”.

## Lịch ôn

`science-memory.js` là triển khai cục bộ dựa trên FSRS-4.5, với bộ 17 trọng số mặc định được công bố, ngưỡng mục tiêu 0.90 và khoảng ôn 1–365 ngày. Đây không phải thư viện ts-fsrs chính thức hay bản mới nhất của Anki; không tối ưu trọng số riêng cho từng người. Mô hình cấp thẻ, thống kê cấp kỹ năng. Lần gợi nhớ thành công trong cùng ngày không kéo dài lịch nhiều lần; khi học lại sau sai trong ngày, có thể hẹn ngày tiếp theo. Sai ở nhận diện đưa thẻ vào nhóm cần ôn; đúng ở nhận diện không tự kéo dài lịch. Các chế độ v16 gửi kết quả vào cùng hệ thống qua studioRecord; các dữ liệu lịch sử trước v20 không được chuyển thành bằng chứng ghi nhớ mới.

## Tinh giản và giao diện

Ba mục chính Học hôm nay, Thư viện, Tiến độ. Giữ Sora và thiết lập sáng/tối, font, motion v16. Giữ các công cụ cũ trong nhóm Công cụ bổ sung để không xóa tính năng hoặc phá dữ liệu. Khu rừng trang trí không còn ở luồng chính; không coi streak/hiệu ứng là bằng chứng học tập. Cấu trúc học ưu tiên tự nhớ trước khi nhìn đáp án, không bắt buộc người học điều hướng qua nhiều chế độ.

## Tài liệu

- `SCIENCE_BASIS.md`: nghiên cứu, liên hệ với tính năng, giới hạn và phương án đánh giá.
- `TEST_RESULTS.md`: kiểm thử đã thực hiện và giới hạn.
- `tests/README.md`: cách chạy lại kiểm thử.
- `LEGACY_V16.md`: tài liệu lưu trữ về bản cũ (không phải hướng dẫn ưu tiên cho v20).

Ứng dụng có nền tảng khoa học, nhưng chưa được xác nhận hiệu quả vượt trội bằng nghiên cứu trên người dùng. Không phải giáo trình Nhật ngữ toàn diện. Cần nội dung phù hợp trình độ và thực hành giao tiếp với người thật.
