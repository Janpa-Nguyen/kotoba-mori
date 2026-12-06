# Cơ sở khoa học và quyết định thiết kế — Kotoba Mori v20

Mục tiêu: khả năng tự gợi nhớ và vận dụng tiếng Nhật, đặc biệt sau khoảng nghỉ; không tối đa hóa lượt click, streak hay số tính năng. Các nghiên cứu dưới đây cung cấp nguyên tắc thiết kế, không phải thử nghiệm trực tiếp trên Kotoba Mori.

| Nghiên cứu / tài liệu | Nguyên tắc | Triển khai và phép đo |
|---|---|---|
| Dunlosky et al. (2013), Improving Students’ Learning With Effective Learning Techniques. https://doi.org/10.1177/1529100612453266 | Practice testing và distributed practice có mức hữu dụng cao trong tổng quan. | Luồng mặc định tự nhớ, kiểm tra cuối phiên và lịch ôn dài hạn thay vì chỉ đọc lại. |
| Karpicke & Roediger (2008), The Critical Importance of Retrieval for Learning. https://doi.org/10.1126/science.1152408 | Gợi nhớ lặp lại củng cố ghi nhớ dài hạn trong thí nghiệm. | Tự nhập không lựa chọn; tự đánh giá là bằng chứng riêng; xem đáp án sau thử nhớ. Kiểm tra toàn bộ nhóm. |
| Kim & Webb (2022), The Effects of Spaced Practice on Second Language Learning: A Meta-Analysis. https://doi.org/10.1111/lang.12479 | Phân tán việc học ngoại ngữ qua thời gian có lợi; không có khoảng cách duy nhất tối ưu cho mọi nhiệm vụ. | Lịch ôn cấp thẻ dựa FSRS-4.5, tách nhịp ôn trong phiên và giữa các phiên. |
| Rawson & Dunlosky (2022), Successive Relearning: An Underexplored but Potent Technique for Obtaining and Maintaining Knowledge. https://doi.org/10.1177/09637214221100484 | Học lại đến khi tự nhớ qua nhiều buổi cách nhau. | Chèn lại câu sai/khó, kiểm tra nhóm; ưu tiên thẻ cần củng cố sau khoảng nghỉ. Không coi điểm đúng ngay là thành thạo. |
| Nakata et al. (2021), Can Cumulative Testing Help Students Learn Second Language Vocabulary? https://doi.org/10.1002/tesq.596 | Bài kiểm tra tích lũy gồm nội dung cũ lẫn mới có lợi trong nghiên cứu. | Trộn thẻ đến hạn qua các bộ; nút kiểm tra tất cả phạm vi được chọn. Giới hạn thời lượng bằng giới hạn thẻ mỗi phiên. |
| Nakata & Suzuki (2019), Mixing Grammar Exercises Facilitates Long-Term Retention. https://doi.org/10.1111/modl.12581 | Xen kẽ cấu trúc có thể hỗ trợ phân biệt và duy trì ngữ pháp. | Xen kẽ thẻ và kỹ năng; bài ngữ pháp trong ngữ cảnh. Random đơn thuần chưa tương đương interleaving có kiểm soát; chưa có chương trình phân biệt đầy đủ mọi cấu trúc. |
| Nation (2007), The Four Strands. https://doi.org/10.2167/illt039.0 | Meaning-focused input, meaning-focused output, language-focused learning, fluency development. | Tám tình huống có đọc/nghe, kiến thức tường minh, tự diễn đạt và luyện đọc thành tiếng. Không tuyên bố đã đạt cân bằng 25% mỗi nhánh trong chương trình tổng thể. |
| Japan Foundation, Irodori. https://www.irodori.jpf.go.jp/en/ | Can-do, nhiệm vụ giao tiếp trong đời sống. | Tình huống nguyên gốc do dự án biên soạn, có mục tiêu can-do. Không sao chép giáo trình và không phải sản phẩm của Japan Foundation. |

## FSRS và các giả định kỹ thuật

Tham khảo công thức FSRS-4.5: https://open-spaced-repetition.github.io/ts-fsrs/guide/model/fsrs-4dot5 và https://github.com/open-spaced-repetition/fsrs4anki/wiki/The-Algorithm. `science-memory.js` là mã tự triển khai phương trình stability/difficulty/retrievability, không phải bản phân phối chính thức, không tải thư viện từ mạng. Đặt mục tiêu lịch ôn 90%, không được hiển thị hoặc hiểu như xác suất đã đo của người học. Giới hạn lịch 365 ngày và xử lý học lại trong ngày là quyết định thiết kế. Lịch ôn dùng chung ở cấp thẻ; các kỹ năng được ghi riêng để chọn dạng câu tiếp theo. Chưa tối ưu tham số, chưa kiểm thử đối chiếu toàn bộ với Anki.

Các quy tắc 3/6 thẻ, tối đa 2 lần chèn, giới hạn mặc định 10 thẻ mới/20 thẻ ôn mỗi phiên được chọn cho trải nghiệm thực tế và tương thích mong muốn học của người dùng. Không có bằng chứng rằng chính những con số này tối ưu cho tất cả. Nếu không còn đủ thẻ để chèn, lặp ở cuối hàng đợi. Nếu học xong vẫn sai, thẻ quay về nhóm cần ôn. Trắc nghiệm và ghép cặp vẫn có ích ở giai đoạn nhận diện; không đánh đồng với tự tạo đáp án.

## Đo lường đúng phạm vi

- Tự nhập đúng/sai: so khớp với đáp án đã lưu hoặc biến thể cho phép. Không có AI đánh giá mọi cách diễn đạt đúng. Tự đánh giá sau khi tự nhớ được lưu riêng.
- Nhớ sau khoảng nghỉ: chỉ ghi nhận lần tự nhập cùng kỹ năng đã từng tự nhập đúng, không có lần tiếp xúc được hệ thống ghi nhận trong 7–29 ngày hoặc >=30 ngày. Tỷ lệ có mẫu số thực tế; đây là chỉ số trên các lượt đủ điều kiện, không đại diện toàn bộ vốn từ, không phải điểm JLPT. Tiếp xúc từ ngoài ứng dụng hoặc một số cách xem nội dung không được quan sát; phép đo không phải thí nghiệm kiểm soát. Không cố tình trì hoãn ôn để thu thập chỉ số.
- Đọc/nghe/ngữ pháp ngữ cảnh: chấm câu có đáp án rõ. Nói, viết mở và luyện trôi chảy chỉ tự đánh giá. TTS phụ thuộc thiết bị; chưa chứng minh khả năng phát âm hoặc nghe hội thoại thật.
- Tiến độ trước v20 được bảo toàn nhưng không suy diễn thành số liệu trễ. Không có dữ liệu thì “Chưa đo”.

## Cách xác nhận v20 có hiệu quả hơn v16 (đề cương, chưa thực hiện)

1. Chọn hai nhóm từ tiếng Nhật tương đương về độ khó, tần suất, độ dài và vốn biết trước; kiểm tra đầu vào, loại từ đã biết khỏi so sánh.
2. Ngẫu nhiên phân nhóm và thứ tự học v16/v20, cân bằng thời gian; nếu nhiều người, cân bằng nhóm theo người và trình độ.
3. Đánh giá không gợi ý ngay sau học, sau 1, 7, 30 ngày; dùng câu mới để đánh giá vận dụng, ghi nhận việc ôn/tiếp xúc giữa các mốc. Nếu muốn đo hiệu quả ôn tự nhiên, cho phép lịch ôn và ghi số phút ôn; nếu muốn đo độ quên không ôn, dùng nhóm từ riêng không tiếp xúc theo thiết kế có kiểm soát.
4. Chỉ số chính: số từ tự nhớ đúng sau 7 ngày trên mỗi giờ học. Chỉ số phụ: 30 ngày, tự đọc, tự tạo từ, vận dụng trong câu, số lỗi tái diễn; báo mẫu số, thời gian học, tỷ lệ bỏ cuộc và độ bất định. Không dùng điểm streak làm kết quả chính.
5. Kiểm thử phần mềm chỉ xác minh tính đúng của quy trình và lưu dữ liệu, không thay thế đánh giá hiệu quả học tập trên người dùng.
