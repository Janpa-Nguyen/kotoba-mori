# GitHub publishing and updates

## Dành cho người học

### Website / PWA

Mở https://janpa-nguyen.github.io/kotoba-mori/ bằng trình duyệt. Có thể dùng menu trình duyệt → Cài ứng dụng / Thêm vào màn hình chính nếu được hỗ trợ. Đợi lần tải đầu hoàn thành trước khi ngắt mạng.

Khi có mạng, ứng dụng kiểm tra bản mới khi mở, quay lại tab, kết nối lại mạng và mỗi giờ. Trình duyệt cũng điều khiển lịch kiểm tra service worker; không bảo đảm cập nhật ngay tức thì. Bản mới tải toàn bộ tài nguyên và kiểm tra SHA-256 trước khi chờ kích hoạt. Nếu mạng lỗi/thiếu tệp/sai nội dung, bản đang dùng vẫn hoạt động.

Không tự tải lại phiên học đang mở. Khi có thông báo bản mới:

1. Hoàn thành/lưu công việc. Sao lưu JSON khi có dữ liệu quan trọng.
2. Đóng các tab Kotoba Mori khác.
3. Bấm **Cập nhật và tải lại** rồi xác nhận. Hoặc đóng mọi tab/cửa sổ PWA rồi mở lại để trình duyệt kích hoạt bản chờ.

Offline dùng bản đã lưu. Bộ nhớ trình duyệt bị xóa, chế độ riêng tư, thiết bị mới hoặc cache bị thu hồi có thể làm offline không khả dụng. Không xóa dữ liệu trang web để cập nhật: thao tác đó có thể xóa tiến độ.

### Windows + Python

1. Cài Python 3.10+ từ https://www.python.org/downloads/; bật PATH nếu dùng `python`.
2. Vào https://github.com/Janpa-Nguyen/kotoba-mori/releases/latest và tải **kotoba-mori-windows.zip**. Không chọn Source code ZIP nếu muốn gói người dùng.
3. Giải nén vào thư mục riêng. Chạy `start.bat` (hoặc `python scripts/launch.py`).
4. Giữ cửa sổ launcher mở khi học. Ứng dụng mở tại **http://127.0.0.1:8765/**. Chỉ lắng nghe loopback, không chia sẻ ra LAN.
5. Lần chạy tiếp theo tự kiểm tra bản phát hành ổn định mới nhất. Đóng mọi tab ứng dụng trước khi dừng/mở lại launcher. Bản đang chạy cố định đến khi launcher dừng; không thay tài nguyên giữa phiên.

Nếu mạng lỗi, GitHub giới hạn API, chưa có release hoặc tải không hợp lệ: dùng bản đã cài hoặc bản đi kèm ZIP. Không có mạng ngay lần đầu vẫn chạy được nội dung đi kèm. Chạy `start.bat --offline` để bỏ qua kiểm tra. Nếu cổng 8765 đang dùng, launcher dừng thay vì đổi cổng hoặc cập nhật phiên đang chạy. Đóng launcher trước hoặc ứng dụng đang chiếm cổng; không đổi địa chỉ tùy ý vì dữ liệu gắn với origin.

Bản ứng dụng cập nhật được lưu trong `%LOCALAPPDATA%\KotobaMori\versions`, con trỏ ở `%LOCALAPPDATA%\KotobaMori\current.json`. Chỉ giải nén tài nguyên tĩnh đã kiểm tra, không chạy mã Python/batch tải từ mạng. Không ghi đè thư mục tải về, bản cũ, bản sao JSON hoặc kho Git. Các phiên bản giữ lại sẽ dùng thêm dung lượng. Nếu bản mới có lỗi chức năng, sau khi đóng launcher có thể đổi tên `current.json` rồi chạy `start.bat --offline` để dùng bản đi kèm; giữ nguyên hồ sơ trình duyệt và origin. Không xóa dữ liệu trình duyệt.

Launcher/batch không tự thay chính nó. Khi thông báo cần launcher mới, tải lại gói Windows từ Releases; dữ liệu học vẫn ở trình duyệt. Gói từ Code → Download ZIP có thể chạy launcher nếu đầy đủ mã nguồn, nhưng mở `dist/index.html` trực tiếp không tự cập nhật.

### Dữ liệu và tin cậy

Tiến độ/thư viện ở localStorage của hồ sơ trình duyệt (`kotoba-mori-v1`), không ở repository, GitHub Releases hay thư mục phiên bản. Updater không xóa hay ghi khóa này. Website HTTPS và localhost là hai vùng dữ liệu khác nhau; xuất/nhập JSON để chuyển. `localhost` khác `127.0.0.1`; khác cổng cũng khác vùng dữ liệu. Không có đồng bộ đám mây, tài khoản học hay sao lưu tự động dữ liệu.

Chỉ chạy bản từ repository chính thức mà bạn tin tưởng. SHA-256 và HTTPS kiểm tra tính toàn vẹn, không phải chữ ký độc lập: người kiểm soát tài khoản GitHub/workflow có thể phát hành JavaScript mới. Không tải launcher từ nguồn lạ. Mã mới có thể thay đổi định dạng dữ liệu về sau; người phát hành phải kiểm tra tương thích và người học nên sao lưu định kỳ.

## Dành cho chủ dự án

### Kết nối và kích hoạt

Repository: https://github.com/Janpa-Nguyen/kotoba-mori (public). Thư mục gốc Git là `kotoba-mori`, không phải thư mục workspace bên ngoài.

1. Đăng nhập GitHub qua Git Credential Manager / công cụ Git của bạn trên máy. Không gửi password/token vào chat hoặc commit vào mã.
2. Trong repository GitHub → **Settings → Pages → Build and deployment → Source → GitHub Actions**.
3. Đẩy commit lên `main`. Workflow **Test, release and deploy** chạy kiểm thử trước khi đóng gói. Có thể chạy lại từ tab Actions → Run workflow.
4. Kiểm tra cả hai job `release` và `deploy`. Nếu Pages chưa bật, release vẫn có thể thành công độc lập. Khi bật Pages xong, chạy workflow lần nữa.
5. Không cần PAT riêng trong repository secrets: workflow dùng `GITHUB_TOKEN` với quyền tối thiểu cho từng job. Chính sách tổ chức có thể hạn chế Actions/Pages/quyền phát hành; xem lỗi job thực tế.

### Các bản sau

```sh
git status
git add dist scripts tests docs .github README.md .gitignore start.bat
git commit -m "Describe the update"
git push origin main
```

Luôn xem diff và loại dữ liệu riêng tư trước khi commit. Mỗi push tạo build có phiên bản commit SHA, site Pages, `application.zip`, `update.json` và `kotoba-mori-windows.zip`. Tag `build-RUN_NUMBER-RUN_ATTEMPT` không ghi đè tag cũ. Release ở trạng thái draft đến khi mọi asset tải lên thành công; sau đó mới đánh dấu latest. Nếu phát hành thất bại, sửa nguyên nhân và chạy workflow lại. Không đánh dấu latest thủ công cho release thiếu asset. Website và release là hai job riêng nên có thể hoàn thành vào thời điểm khác nhau.

Không triển khai trực tiếp `dist` chưa đóng gói nếu muốn hash/version tự động: dùng workflow hoặc `scripts/package_release.py`. Mã nguồn có version mặc định chỉ phục vụ phát triển; build sản xuất nhúng phiên bản và hash mọi tài nguyên được cache.

### Kiểm thử cục bộ

```sh
python -m unittest discover -s tests -p "test_updates.py" -v
npm install --no-save --package-lock=false playwright@1.58.2
npx playwright install chromium
node tests/pwa_updates.cjs
python scripts/package_release.py --output output/release-example --version local-test --tag build-0-1
```

Thư mục output phải chưa tồn tại. Browser tests tạo hồ sơ cô lập và máy chủ kiểm thử; không mở hồ sơ học thật. Python tests dùng thư mục tạm cô lập cho các trường hợp update, lỗi mạng, hash sai và archive không an toàn. Không dùng dữ liệu học thật làm fixture hoặc commit JSON backup lên GitHub.
