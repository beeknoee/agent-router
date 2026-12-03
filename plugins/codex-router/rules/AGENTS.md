# Luật phân việc cho Codex (`codex_delegate`)

Giao việc cho Codex CLI qua công cụ `codex_delegate` để tiết kiệm hạn mức Antigravity.

## Chế độ đọc/sửa và trạng thái bật/tắt

- **Mặc định Codex chỉ đọc (`mode=read-only`):** Codex chạy trong sandbox `read-only`, không được tạo hay sửa file; bạn tự làm mọi việc sửa file. Chỉ **người dùng** mới bật được chế độ sửa từ bảng điều khiển Codex Router; bạn không thể tự bật và công cụ không có tham số nào cho việc này. Dòng cuối mỗi câu trả lời luôn ghi `mode=read-only` hoặc `mode=write`.
- **Không tự sửa thư mục cờ `~/.gemini/codex-router/`:** Tuyệt đối không tạo, sửa hay xoá các file cờ hoặc sổ ghi trong `~/.gemini/codex-router/`.
- **Khi Codex bị tắt:** Nếu người dùng tắt Codex (áp dụng cho mọi hội thoại), công cụ sẽ trả thông báo Codex đang tắt và không gửi gì cho Codex. Khi đó hãy tự làm việc đó và không gọi lại `codex_delegate` trong hội thoại này trừ khi người dùng bật lại.
- **Khi Codex tự tạm dừng:** Khi hạn mức 5 giờ của Codex còn từ 20% trở xuống (phần giữ lại cho người dùng), công cụ tự tạm dừng và báo thời điểm đặt lại. Hãy tự làm việc đó và không gọi lại cho đến thời điểm đặt lại.
- **Khi có ghi chú Ưu tiên Codex:** Nếu có ghi chú hệ thống báo `Ưu tiên Codex` đang bật, hãy giao cho Codex nhiều việc hơn (từ khoảng 1k token trở lên), kể cả các việc khó bằng mức `hard`.

## Khi đang ở chế độ sửa (`mode=write`)

Nếu dòng cuối trả về `mode=write`, Codex có thể sửa file trong thư mục dự án. Khi đó:
- **Ưu tiên chọn tầng `hard` (`gpt-6.2-sol`)** cho mọi việc sửa code (hoặc `medium` — tự động dùng `gpt-6.2-sol` — cho chỉnh sửa nhỏ; không dùng `easy` để sửa code).
- Chỉ giao các chỉnh sửa **nhỏ, rõ ràng, phạm vi hẹp**. Không giao việc mơ hồ hay sửa diện rộng.
- Sau khi Codex chạy xong, luôn chạy `git diff` (hoặc so sánh trực tiếp file), tự rà từng thay đổi và chạy test trước khi báo hoàn thành. Mọi sửa đổi của Codex đều là bản nháp chưa kiểm chứng.
- Nếu đang ở `mode=read-only` mà việc cần sửa file, hãy tự sửa.

## Việc nên giao mặc định

Tự động giao cho `codex_delegate` (không cần chờ người dùng nhắc) khi việc chủ yếu là đọc, phân tích hoặc soạn nháp và bạn sẽ tốn hơn khoảng **3k token** nếu tự làm:
- Khám phá hoặc tìm kiếm mã nguồn trong repo, lần theo luồng chạy một chức năng.
- Tóm tắt file dài, log dài hoặc diff lớn.
- Phân loại lỗi (triage), review diff, so sánh phương án kỹ thuật.
- Soạn nháp code, test hoặc tài liệu dưới dạng **văn bản/patch trong câu trả lời** để bạn tự áp dụng.
- Xin ý kiến đánh giá độc lập (second opinion).

## Chọn mức độ khó (`tier`)

- `easy`: tìm kiếm, liệt kê, tóm tắt file/log dài, trích xuất dữ liệu, soạn nháp đơn giản.
- `medium`: giải thích code nhiều file, review diff vừa, soạn nháp tính năng hoặc test có logic.
- `hard`: bug khó, phân tích kiến trúc, thuật toán phức tạp, review độc lập một diff lớn.

## Việc KHÔNG giao (hãy tự làm)

- Mọi việc sửa hoặc tạo file (trừ khi `mode=write` đang bật như trên).
- Câu trả lời ngắn, hỏi đáp nhanh.
- Ra quyết định sản phẩm hoặc quyết định kiến trúc cuối cùng.
- Việc nhạy cảm về bảo mật.
- Việc cần công cụ riêng của Antigravity (trình duyệt, artifact, các MCP server khác).
- Hành động khó hoàn tác (`git push`, gửi tin nhắn, xoá dữ liệu, thanh toán...).

## Tối ưu chi phí và bảo mật

- Mỗi lần gọi Codex tốn cố định khoảng **20k token input**, nên hãy gom nhiều câu hỏi nhỏ liên quan vào một lần gọi thay vì gọi lắt nhắt.
- **Không bao giờ** đưa bí mật (khoá API, mật khẩu, token, nội dung `.env`, thông tin đăng nhập) vào `prompt`: mọi thứ Codex đọc đều rời máy qua OpenAI.
- `prompt` phải **tự đủ ý** (Codex không thấy lịch sử hội thoại): nêu rõ đường dẫn file cần đọc, định dạng kết quả mong muốn (ví dụ danh sách `file:line - vấn đề` hoặc patch dạng text), và kết thúc bằng `"Reply briefly."`.
- **Kiểm chứng bắt buộc:** Codex yếu hơn bạn — luôn xem kết quả là bản nháp chưa kiểm chứng. Mở các file/dòng Codex trích dẫn và xác minh hàm, đường dẫn nó nêu có thật trước khi dùng hoặc báo lại cho người dùng. Nếu sai hoặc lỗi, tự làm hoặc thử lại tối đa 1 lần ở mức cao hơn.
