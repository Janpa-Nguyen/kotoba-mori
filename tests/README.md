Optional reproducible Chromium smoke test: install Python Playwright (`pip install playwright`, then `playwright install chromium`), and run `python tests/smoke.py` from the project directory. Set CHROMIUM_PATH to a compatible installed browser if needed. The test uses an isolated document and mock localStorage; it saves screenshots to test-previews. It does not access or modify your real browser study data.


V16: `CHROMIUM_PATH=/usr/bin/chromium python tests/navigation_v16.py` kiểm tra xáo trộn và điều hướng thẻ đã học. Đặt PREVIEW_DIR để lưu ảnh tại thư mục khác.

V20: chạy `CHROMIUM_PATH=/usr/bin/chromium PREVIEW_DIR=./science-previews python tests/science_v20.py`. Dùng Python Playwright và Chromium. Các test tạo trình duyệt cô lập, nạp nguồn và giả lập localStorage; không tác động vào dữ liệu thật. Chạy các bộ `navigation_v16.py`, `smoke.py`, `sky_v15.py` để kiểm tra hồi quy. Hãy dùng thư mục preview khác nhau để tránh ghi đè ảnh.
