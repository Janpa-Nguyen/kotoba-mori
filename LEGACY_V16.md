# Kotoba Mori v16 — Random & Back Navigation

Nâng cấp từ v15. Không đổi khóa dữ liệu `kotoba-mori-v1` hoặc schema bản sao JSON version 1. Giữ toàn bộ theme và công cụ học hiện có.

- Ôn tập: mặc định **Ngẫu nhiên**. Xáo thẻ trong mỗi nhóm ưu tiên, giữ đúng lịch ôn và thẻ cần lặp lại sau 3/6 lượt đánh giá; nếu nhóm quá ngắn, quy tắc chèn lại sớm của bản cũ vẫn áp dụng. Chọn **Theo thứ tự** để dùng thứ tự thư viện trong mỗi nhóm ưu tiên. Lựa chọn được lưu riêng trên trình duyệt.
- Nút **Xáo lại** đổi thứ tự thẻ chưa trả lời; nếu đã lật thẻ hiện tại, giữ nguyên thẻ đó. Không thay đổi điểm hay lịch ôn. Học gộp và Kiểm tra lại dùng cùng lựa chọn thứ tự.
- Learning Flow: bước Làm quen nay cũng xáo ngẫu nhiên; các bước còn lại giữ cơ chế trộn có sẵn. Phiên v15 đang dở giữ nguyên hàng đợi. Adaptive Learning vẫn chọn nhóm theo mức ưu tiên, rồi trộn thứ tự nhóm; Practice Lab đã trộn từ trước.
- **Thẻ trước**: mở thẻ đã đi qua trong phiên, xem mặt chữ, cách đọc, nghĩa, kết quả; dùng Thẻ trước/Thẻ sau, phím mũi tên trái/phải hoặc Esc. Nút Về thẻ đang học trả lại đúng vị trí đang dở. Xem lại chỉ đọc, không chấm lại hoặc cộng điểm. Có trong Ôn tập, Học gộp, Kiểm tra lại, Learning Flow, Practice Lab và Adaptive Learning.
- Lịch sử xem lại của Ôn tập thường, Học gộp và Practice Lab chỉ tồn tại trong phiên hiện tại. Learning Flow và Adaptive đọc kết quả đã lưu nên tiếp tục xem lại được sau khi mở lại phiên, trong giai đoạn đang học.
- Khi nâng cấp sang thư mục hoặc địa chỉ khác, xuất JSON ở bản cũ và khôi phục ở bản mới nếu dữ liệu không tự hiện. Mở `dist/index.html` như trước.

Kiểm thử: `tests/navigation_v16.py` và `tests/smoke.py`; xem TEST_RESULTS.md. Ảnh được chụp từ Chromium với mã nguồn thực và dữ liệu mẫu, LocalStorage mô phỏng. Không kiểm thử PWA trên hosting thật trong lần này.

---

# Kotoba Mori v15 — Soft Sky Experience

Nâng cấp từ v14.1, giữ toàn bộ các chức năng học của v13. Mở `dist/index.html` bằng trình duyệt hiện đại. Toàn bộ hình mây vector được đóng gói trong CSS, không tải ảnh từ mạng.

## Điểm mới v15

- Sora: xanh trời pastel; Akatsuki: bình minh; Yūgure: chiều tím; Tsukiyo: đêm trăng. Mây vector có đường viền nối liền, lớp sáng/tối, chuyển động chậm trên nền và dashboard.
- Đồng bộ bảng màu, logo, sidebar, thẻ, biểu mẫu và Learning Flow; giữ màu đúng/sai để phân biệt trạng thái học.
- Studio → Giao diện: bộ 4 theme bầu trời hiển thị riêng, xem trước Flashcard, 6 theme cổ điển giữ lại. Hiệu ứng chuyển theme 260 ms khi không bật giảm chuyển động.
- Không gian bầu trời: Mây trôi nhẹ / Mây tĩnh / Nền đơn giản. Giảm chuyển động hoặc thiết lập giảm chuyển động của hệ điều hành tắt hoạt ảnh mây.
- Khi chọn theme, áp dụng sáng/tối mặc định. Đổi sáng/tối thủ công được lưu và không bị ghi đè khi chỉnh font, cỡ chữ hoặc mở lại. Lần đầu nâng cấp từ v14, sửa cặp theme bầu trời/sáng tối cũ theo mặc định, sau đó giữ lựa chọn thủ công.
- Không thay đổi khóa dữ liệu học `kotoba-mori-v1` hoặc schema JSON version 1. Tùy chọn giao diện lưu riêng; trước khi đổi thư mục/địa chỉ website, hãy xuất bản sao dữ liệu và khôi phục nếu cần.
- Service worker dùng cache v15 mới. Chưa xác nhận PWA và cài đặt offline qua hosting thật; kiểm thử Chromium dùng mã nguồn thực nạp trực tiếp và LocalStorage mô phỏng vì môi trường chặn điều hướng HTTP/file. Hình chụp sử dụng dữ liệu mẫu.

## Cách nâng cấp

1. Sao lưu dữ liệu ở bản đang dùng, lưu JSON ở nơi an toàn.
2. Giải nén v15 và mở `dist/index.html` hoặc thay toàn bộ thư mục dist trên hosting.
3. Nếu dữ liệu chưa hiện, dùng Khôi phục bản sao và chọn JSON. Kiểm tra bài học và lịch ôn trước khi xóa bản cũ.
4. Studio → Giao diện → Sora → Không gian bầu trời: Mây trôi nhẹ.

Kiểm thử: `tests/smoke.py` và `tests/sky_v15.py`; xem `TEST_RESULTS.md`.

---

## Tài liệu tính năng kế thừa

# Kotoba Mori v13 — Personal Learning Studio

Bản phát hành hợp nhất v10–v13, nâng cấp từ v9. HTML/CSS/JavaScript thuần, không cần npm, backend hoặc API AI. Mở `dist/index.html`, hoặc triển khai toàn bộ thư mục `dist` trên máy chủ tĩnh. Từ thanh bên, mở **Studio**. Dữ liệu mặc định vẫn là 142 thẻ gốc; không chứa kết quả kiểm thử.

## Nâng cấp từ v9

1. Ở v9, chọn **Sao lưu dữ liệu** và giữ tệp JSON ở nơi an toàn.
2. Giải nén v13, mở `dist/index.html` (hoặc thay thế toàn bộ tệp tĩnh trên hosting hiện có).
3. Nếu đổi thư mục, URL hoặc trình duyệt, chọn **Studio → Dữ liệu → Chọn bản sao để xem trước**, sau đó xác nhận khôi phục. Nếu dùng cùng origin và dữ liệu LocalStorage vẫn còn, ứng dụng đọc khóa `kotoba-mori-v1` như trước.
4. Kiểm tra bộ thẻ, số lượt ôn và phiên Learning Flow đang dở. Đừng xóa bản sao cũ trước khi kiểm tra.

JSON vẫn có `version: 1`. Các phần mới là tùy chọn: `card.studioSkills`, `studio.events`, `studio.confusions`, `studio.sessions`, `studio.sentences`, `studio.run`. Không tự diễn giải kết quả v9 thành điểm kỹ năng. Hồ sơ cũ, lịch ôn và phiên Learning Flow hợp lệ được giữ. Định dạng v13 được thiết kế để đọc bản sao v9; không bảo đảm phiên v13 có dạng câu hỏi mới có thể tiếp tục trong bản v9 cũ. Sao lưu xuất JSON không bao gồm tùy chọn giao diện riêng của trình duyệt.

## v10 — Adaptive Learning

- Chọn nhóm 10/15/20/30/50 thẻ từ bộ đã chọn; ưu tiên lỗi, kỹ năng yếu, thẻ đến hạn. Câu hỏi ưu tiên kỹ năng chưa đo hoặc có tỷ lệ đúng thấp. Kiểm tra đầu vào đo một lần mỗi thẻ trong nhóm, không lặp lại.
- Hồ sơ ghi nhớ riêng: nghĩa, nhận diện chữ từ nghĩa, đọc kana đã lưu, tự nhập mặt chữ, nghe (Practice Lab), ngữ pháp, nhập đáp án hỗn hợp cũ, tự đánh giá Flashcard và tự đánh giá nét viết. Điểm = số lần đúng / số lần thử; chưa có dữ liệu hiển thị Chưa đo. Nhập chữ không phải chấm chữ viết tay. Tự đánh giá nét viết có thể thực hiện từ chi tiết thẻ sau khi luyện viết.
- Smart Learning Loop: trả lời sai trong vòng luyện thì chèn sau 3 câu khác, nếu lại sai thì chèn sau 6 câu khác; nếu không đủ câu sẽ chèn cuối hàng đợi. Tối đa 2 lượt chèn lại/thẻ trong mỗi phiên để tránh lặp vô hạn. Chọn dạng khác nếu có. Checkpoint cuối kiểm tra đủ tất cả thẻ gốc đúng một lần. Có thể luyện lại nhóm sai. Phiên thích ứng lưu thứ tự câu, phản hồi, điểm và tiến độ trong JSON, không lưu nội dung đang gõ chưa xác nhận.
- Error Notebook lấy lỗi từ v9 và các kết quả mới; có lọc theo bộ và trạng thái. Confusion Lab ghi cặp khi xác định được duy nhất thẻ khác tương ứng với phương án sai hoặc ghép sai đã ghi nhận. Không đoán cặp từ lỗi gõ/bỏ qua. Cặp quá giống nhau về nghĩa/mặt chữ không tự tạo câu phân biệt.
- Practice Lab Smart dùng dạng câu hỏi theo kỹ năng; Learning Flow v9 vẫn đủ năm giai đoạn, chọn dạng thích ứng khi tạo hàng đợi luyện/củng cố/kiểm tra. Vòng lặp chèn 3/6 câu nằm trong Studio; lịch ôn Flashcard cũ và hàng đợi Learning Flow độc lập. Không tự ghi lịch ôn từ quiz.

## v11 — Motion & Appearance

- Theme Studio: Mori, Sakura, Matcha, Paper, Midnight, Zen. Bảng màu sáng/tối, font Nhật Mincho/Gothic theo font có trên thiết bị, cỡ chữ thẻ, giảm chuyển động.
- Thanh nổi phiên dở hỗ trợ tiếp tục Learning Flow hoặc Adaptive. Khi có cả hai phiên, ưu tiên Adaptive ngoài màn hình đó; Learning Flow vẫn mở qua thanh bên.
- Hiệu ứng nút, thanh tiến độ và chuyển trang. Shared Element dùng View Transition API khi có hỗ trợ (từ thẻ bài học sang màn hình ôn/lộ trình); khi không có hỗ trợ hoặc giảm chuyển động thì dùng giao diện thông thường.
- Phím 1–4 cho lựa chọn hoặc tự đánh giá; Enter cho tiếp tục khi không gõ; Space lật thẻ; Ctrl/Cmd K tìm nhanh. Vuốt ngang thẻ ôn thường để lật, sau lật vuốt trái Quên, phải Nhớ. Không áp dụng swipe cho học gộp hoặc vùng tập viết.

## v12 — Japanese Toolkit

- Từ điển cá nhân tra Nhật, cách đọc, tiếng Việt không dấu, ví dụ và lọc bộ; chỉ tìm dữ liệu thư viện. Có phát âm và chi tiết thẻ.
- Kanji Explorer hiển thị chữ Hán xuất hiện trong thư viện, các liên kết thành phần/hình dạng thủ công cho 13 nhóm gốc, chữ liên quan, ghi chú giới hạn, từ vựng chứa chữ và nét viết KanjiVG nếu có. Không phải từ điển bộ thủ, từ nguyên hay JLPT đầy đủ. Không có dữ liệu thì hiện thông báo thay vì suy diễn.
- Sentence Builder gồm 12 câu cơ bản tuyển chọn sẵn (trợ từ, mẫu câu, động từ lịch sự). Chọn mảnh để sắp xếp, kiểm tra, giải thích và lưu kết quả. Chấm theo mẫu và phương án đã định nghĩa, không tự nhận diện mọi câu Nhật hợp lệ.

## v13 — Personal Learning

- Analytics: tỷ lệ đúng thực tế, thẻ đã đo, bảng kỹ năng, hoạt động 7 ngày và lịch sử kết quả các phiên từ v13. Dữ liệu sự kiện giữ tối đa 3.000 bản ghi, phiên 200, cặp nhầm 1.000, câu mẫu 200; tổng số thử và đúng trên từng thẻ vẫn được lưu. Không phải xác suất nhớ lâu dài.
- Daily Review chọn thẻ yếu, đến hạn hoặc chưa học từ bộ đã chọn theo kích thước checkpoint; lấy giờ/ngày của thiết bị. Không cần chờ phút để ôn thẻ sai trong Studio.
- Backup Center: tải bản sao JSON, xem trước và xác nhận thay thế; Smart Import nhập dữ liệu TSV (Nhật, cách đọc, nghĩa, ví dụ phân cách Tab). Xem trước dòng lỗi/trùng, thêm thẻ mới, không ghi đè tiến độ. Phát hiện trùng theo mặt trước + nghĩa trong cùng bộ sau chuẩn hóa, không dò mọi từ đồng nghĩa.
- PWA: manifest, biểu tượng và service worker cache tài nguyên tĩnh, cần HTTPS hoặc localhost và trình duyệt hỗ trợ. Mở file cục bộ vẫn có thể sử dụng ứng dụng không cần mạng. Cài PWA/cache offline chưa được xác nhận trong kiểm thử do môi trường chặn điều hướng localhost. Giọng Nhật tùy thiết bị, chưa kiểm thử phát âm thật.

## Kiểm thử v13

Xem `TEST_RESULTS.md`. Ảnh preview lấy từ Chromium chạy chính HTML/CSS/JS với dữ liệu mẫu và kết quả test; mã nguồn phát hành không lưu tiến độ này. Kiểm tra trong môi trường cô lập nạp tài nguyên trực tiếp, LocalStorage mô phỏng; chưa triển khai hosting thật. Phần tích hợp animation/PWA, giọng đọc, cảm ứng trên điện thoại thật cần kiểm thử thực tế. Các tính năng mới đã có đường lui khi trình duyệt không hỗ trợ API.

---

# Lịch sử v9 và các tính năng kế thừa

# Kotoba Mori v9 - Learning Flow

Bản nâng cấp trực tiếp từ kotoba-mori-source-v8.zip. Website tĩnh HTML/CSS/JavaScript, không cần npm hoặc API mới.

## Chạy website

- Giải nén ZIP và mở `dist/index.html` bằng trình duyệt hiện đại (Chrome, Edge, Firefox).
- Khi triển khai trên máy chủ tĩnh, dùng thư mục `dist` như bản v8.
- Nếu dùng Python, mở terminal ở thư mục `dist`, chạy `python -m http.server 8000`, rồi mở `http://localhost:8000`.

## Dữ liệu và nâng cấp

- Giữ nguyên `kotoba-mori-v1` (khóa lưu trữ), định dạng bản sao JSON version 1, toàn bộ dữ liệu mẫu và dữ liệu KanjiVG.
- Trước khi chuyển website sang địa chỉ/thư mục khác, hãy dùng **Sao lưu dữ liệu** ở bản v8 rồi **Khôi phục bản sao** ở bản v9. Dữ liệu LocalStorage gắn với địa chỉ website/trình duyệt.
- Tùy chọn giao diện và mục tiêu ngày lưu riêng trên thiết bị.
- Bản nguồn có 142 thẻ mẫu thuộc 4 bộ. Thư mục Kanji xuất hiện khi có bộ Kanji theo bài trong dữ liệu nhập như ở v6; không có dữ liệu giả hoặc tiến độ thử nghiệm trong ZIP.

## Tính năng mới v9 — Learning Flow

Mở **Lộ trình** trong sidebar hoặc nút **Học theo lộ trình** ở từng bộ thẻ. Chọn một hoặc nhiều bộ (toàn bộ thẻ trong các bộ đã chọn). Năm giai đoạn:

1. **Làm quen / Explore:** xem từng thẻ, cách đọc, nghĩa, ví dụ nếu có. Có công cụ phát âm và luyện viết nếu phù hợp.
2. **Gợi nhớ / Recall:** trộn thẻ, tự nhớ trước khi lật, đánh giá Quên / Khó / Nhớ / Dễ (Space và phím 1–4).
3. **Luyện tập / Practice:** kiểm tra mỗi thẻ một lần bằng chọn nghĩa, nhớ ngược, tự gõ, hoặc nhóm ghép cặp ngắn khi có ít nhất hai cặp khác nhau. Thẻ ngữ pháp có đáp án rõ ràng dùng điền phần thiếu; thẻ khác dùng đáp án đã lưu.
4. **Củng cố / Reinforce:** chỉ lấy hợp của thẻ được đánh giá Quên/Khó và thẻ trả lời sai hoặc bỏ qua ở bước 3. Đổi dạng câu hỏi khi dữ liệu cho phép. Nếu không có thẻ yếu, hiển thị hoàn thành bước này và chuyển tiếp.
5. **Kiểm tra / Mastery Test:** trộn và kiểm tra tất cả thẻ đã chọn, mỗi thẻ một lần, kể cả thẻ đã trả lời đúng ở các bước trước. Tổng kết điểm, thẻ sai, nút học lại riêng các thẻ sai (tạo lộ trình mới).

- Một phiên đang học hoặc kết quả cuối gần nhất được lưu trong trường tùy chọn `learningFlow` của cùng bản sao JSON version 1. Tự lưu thứ tự thẻ/câu, lựa chọn câu hỏi, vị trí, trạng thái lật thẻ, phản hồi và kết quả sau mỗi thao tác đã xác nhận. Nội dung đang gõ chưa bấm kiểm tra không được lưu. Tạm dừng để về Tổng quan, bấm Học tiếp để khôi phục. Khi tạo phiên mới, phiên cũ được thay thế sau xác nhận nếu đang dở; các kết quả quiz từng thẻ vẫn giữ nguyên.
- Ghi kết quả quiz và trạng thái phiên cùng một lần lưu để tránh cộng điểm lại khi khôi phục màn hình phản hồi. Giai đoạn Làm quen/Gợi nhớ không tự cập nhật lịch ôn. Các câu quiz trong bước 3–5 cập nhật `moriPractice` (Memory Map), không sửa `reviews`, `due`, `interval`, `practiceAfter` hay lịch sử mục tiêu ngày. Cơ chế lặp lại sau 3/6 thẻ của Ôn tập cũ giữ nguyên.
- Thứ tự thẻ được giữ khi tạm dừng, và mỗi giai đoạn có thanh tiến độ riêng. Nếu thẻ đã chọn bị sửa nội dung, di chuyển hoặc xóa trong lúc học dở, lộ trình yêu cầu tạo lại để tránh chấm theo dữ liệu cũ; kết quả quiz đã lưu vẫn giữ nguyên. Nếu trường phiên bị hỏng, bỏ trường đó khi nhập bản sao thay vì làm mất dữ liệu thẻ.
- Không dùng API, điểm số là kết quả kiểm tra trong buổi học chứ không chứng minh ghi nhớ dài hạn. Đáp án tự gõ so khớp dữ liệu đã lưu, chuẩn hóa Unicode và khoảng trắng; không đánh giá bằng AI. Hỗ trợ sáng/tối, điện thoại và giảm chuyển động.

### Kiểm thử v9

Kiểm tra cú pháp JS và luồng tương tác Chromium: lộ trình N5 đủ 30 thẻ từ đầu tới cuối (bao gồm ghép cặp, nhập chữ, bỏ qua, củng cố nhóm yếu, kiểm tra toàn bộ, xem điểm, luyện riêng thẻ sai); khôi phục khi đã lật thẻ và khi đang xem phản hồi, xác nhận không cộng kết quả hai lần; chọn nhiều bộ và tạo câu ngữ pháp; tương thích bản sao cũ, bỏ phiên lỗi, phát hiện thẻ đã sửa; smoke test Practice Lab và lịch lặp lại 3 thẻ của v8; giao diện tối và không tràn ngang ở 390 px. Không phát hiện lỗi JS trong các luồng kiểm tra cuối. Chromium trong môi trường cô lập chặn điều hướng HTTP/file, vì vậy thử bằng HTML/CSS/JS nạp trực tiếp và LocalStorage mô phỏng; chưa thử hosting thật hay giọng đọc tiếng Nhật. Ảnh chụp dùng dữ liệu mẫu và kết quả kiểm thử, không có tiến độ thử trong ZIP mã nguồn.

## Tính năng kế thừa từ v8

- Practice Lab: 7 chế độ (luyện thông minh, trắc nghiệm, nhớ ngược, tự gõ, ghép cặp, ngữ pháp và luyện nghe). Chọn bộ và số thẻ 10/20/30/50; câu sai có thể luyện lại sau khi kết thúc phiên. Luyện thông minh ưu tiên 50% thẻ yếu, 30% đang củng cố, 20% nhớ tốt khi có đủ thẻ; tự bổ sung từ các nhóm khác khi thiếu. Quiz không thay đổi lịch ôn Flashcard.
- Memory Map: 4 trạng thái dựa trên kết quả quiz và lịch ôn, lọc theo nhóm/bộ, mở chi tiết từng thẻ hoặc luyện riêng nhóm đã chọn. Đây là chỉ báo heuristic chứ không phải đo lường trí nhớ đã được xác thực.
- Khu rừng từ vựng: một lá cho mỗi thẻ từng được đánh giá hoặc luyện quiz, cây lớn dần theo tỷ lệ thẻ đã tiếp xúc. Không giả lập tiến độ.
- Tìm kiếm Ctrl/Cmd + K, hỗ trợ tiếng Việt không dấu, mở thẻ hoặc bộ, phím mũi tên và Enter; thanh bên thu gọn trên máy tính, danh sách ba bộ vừa truy cập.
- Hiệu ứng xếp chồng, thẻ xuất hiện trượt vào, chuyển màn hình, kết quả cuối phiên và hỗ trợ giảm chuyển động theo tùy chọn hệ điều hành.
- Kết quả quiz lưu trên từng thẻ (moriPractice), điểm tự đánh giá gần nhất (moriRating). Các trường này là tùy chọn, vẫn dùng schema version 1 và khóa lưu trữ cũ. Tùy chọn sidebar và bộ vừa truy cập lưu riêng trên thiết bị. Bản sao JSON chứa dữ liệu thẻ và kết quả quiz, không chứa các tùy chọn giao diện riêng.

### Lưu ý về bài luyện

- Câu trắc nghiệm/ghép cặp tạo từ dữ liệu thẻ thực có; không có AI tạo câu hoặc đáp án mới. Đáp án tự gõ so khớp mặt trước hoặc cách đọc đã lưu, có chuẩn hóa Unicode và khoảng trắng; không tự nhận diện mọi từ đồng nghĩa hoặc cách viết thay thế.
- Luyện ngữ pháp tự động chỉ áp dụng cho thẻ có chỗ trống và câu trả lời tiếng Nhật được ghi theo dạng “Điền ...” rõ ràng trong lời giải. Các thẻ ngữ pháp khác vẫn học bằng Flashcard.
- Luyện nghe chỉ bật khi trình duyệt phát hiện giọng tiếng Nhật. Chất lượng và khả năng offline của giọng đọc tùy hệ điều hành. Các chức năng còn lại không cần mạng.
- Rời trang luyện sẽ kết thúc phiên đang mở; các câu đã trả lời vẫn được lưu. Kết quả làm sai không tự động sửa lịch lặp lại sau 3/6 thẻ của bản cũ.

## Tính năng kế thừa từ v7

- Giao diện Mori xanh rừng, chế độ sáng/tối, bố cục responsive.
- Mục tiêu 10/20/30/50 lượt đánh giá/ngày; mặc định 20. Biểu đồ 7 ngày, chuỗi ngày học liên tiếp và tỷ lệ thẻ đã từng được đánh giá theo bộ. Đây không phải tỷ lệ ghi nhớ được xác nhận.
- Thẻ học có chuyển động, thanh tiến độ theo số thẻ khác nhau đã đánh giá trong lượt, chế độ tập trung ẩn các tùy chọn học gộp và kiểm tra lại, phím tắt cũ.
- Bảng viết trực tiếp bằng chuột hoặc cảm ứng, mẫu nét có thể bật/tắt, hoàn tác nét cuối và xóa bảng. Chỉ hỗ trợ luyện viết, không tự động nhận diện/chấm đúng sai hoặc lưu chữ viết.
- Mở nhanh từng bộ thẻ trong thư viện.
- Lịch ôn, học gộp, kiểm tra lại, ngữ pháp và nhập/xuất bản sao giữ cơ chế v6. Mục tiêu và biểu đồ dựa trên lịch sử lượt đánh giá cập nhật lịch ôn (không tính học gộp và kiểm tra lại).
- Tính năng nghe tiếng Nhật vẫn phụ thuộc vào giọng nói hỗ trợ trên hệ điều hành/trình duyệt.

## Kiểm thử lịch sử v8

Đã kiểm tra cú pháp JavaScript và tương tác trong Chromium bằng tài liệu kiểm thử cô lập: 142 thẻ mẫu; trắc nghiệm 10 câu, làm lại 4 câu sai, nhớ ngược, tự gõ, ngữ pháp, ghép cặp đúng/sai, Memory Map, chi tiết và luyện riêng thẻ, tìm kiếm không dấu và Enter, Flashcard và lịch lặp lại, tỷ lệ Smart Practice 10/6/4, parse bản sao cũ và mới, khôi phục từ dữ liệu lưu mô phỏng trên một trang mới, chế độ tối và không tràn ngang tại chiều rộng 390px. Không phát hiện lỗi JavaScript trong các luồng đã chạy. Môi trường kiểm thử chặn điều hướng web thông thường nên đã nạp HTML/CSS/JS trực tiếp và mô phỏng LocalStorage; chưa kiểm tra trên hosting thật hoặc phát âm giọng Nhật thực tế. Ảnh preview dùng dữ liệu mẫu và tiến độ kiểm thử, không phải tiến độ cá nhân. ZIP nguồn không chứa tiến độ kiểm thử.

Dữ liệu nét viết: KanjiVG © Ulrich Apel, CC BY-SA 3.0. Xem `dist/kanjivg-license.txt`.
