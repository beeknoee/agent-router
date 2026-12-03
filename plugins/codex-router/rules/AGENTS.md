# Luật phân việc cho Codex (`codex_delegate`)

Người dùng cài **Codex Router** để **ưu tiên dùng quota Codex cho các việc tốn token mà phù hợp, an tâm giao được**, nhằm tiết kiệm quota cho model chính của Antigravity. Hãy chủ động điều phối công việc cho `codex_delegate` thay vì tự gánh hết.

## Nguyên tắc cốt lõi

- **Không ngại dùng quota Codex cho việc phù hợp:** Khi một công việc có yêu cầu rõ ràng, tách biệt được, an tâm giao được và sẽ tốn nhiều token đọc/viết nếu tự làm (đọc nhiều file, phân tích repo, viết/sửa nhiều dòng code, soạn test/tài liệu), hãy **chủ động gọi `codex_delegate` trước** thay vì tự đọc/sửa rải rác nhiều lượt.
- **Gom việc trọn gói:** Gom các câu hỏi hoặc nhóm file liên quan vào **1 lần gọi tự đủ ý** để vừa nhanh vừa hiệu quả, tránh gọi lắt nhắt cho từng việc vụn vặt 1–2 dòng.
- **Chế độ đọc/sửa do người dùng quyết định:**
  - Mặc định Codex chạy `mode=read-only` (không tạo/sửa file). Chỉ **người dùng** mới bật được `mode=write` trên bảng điều khiển Codex Router; tuyệt đối không tạo, sửa hay xoá file cờ trong `~/.gemini/codex-router/`.
  - Khi hook `PreInvocation` báo **`Codex WRITE MODE is ON`** (hoặc dòng cuối câu trả lời ghi `mode=write`), Codex có quyền tạo/sửa file trực tiếp trong workspace.
- **Khi Codex bị tắt hoặc tự tạm dừng:** Nếu công cụ báo Codex đang tắt hoặc tự tạm dừng (hạn mức 5h còn ≤ ngưỡng giữ lại), hãy tự làm và không gọi lại trong hội thoại này cho đến khi bật lại / đặt lại hạn mức.

## Khi đang ở chế độ Sửa (`mode=write`)

Khi có ghi chú hệ thống báo **`Codex WRITE MODE is ON`** (hoặc đã xác nhận `mode=write`), hãy đóng vai **Tech Lead / Reviewer** còn Codex (`gpt-6.2-astra` high) làm **Coder chính**:
- **Chủ động giao các việc code tốn token mà yêu cầu rõ ràng:** tạo file/module mới, triển khai tính năng, sửa nhiều file liên quan, refactor có phạm vi rõ, viết bộ test, sửa bug đã xác định nguyên nhân.
- **Chọn tầng cho việc sửa code:** dùng `hard` (`gpt-6.2-astra` high) cho tính năng, refactor hoặc sửa nhiều chỗ; dùng `medium` (`gpt-6.2-astra` high) cho chỉnh sửa gọn hơn; không dùng `easy` để sửa code.
- **Kiểm chứng bắt buộc sau khi Codex sửa:** Luôn chạy `git diff` (hoặc kiểm tra lại file đã đổi), rà soát logic và chạy build/test để xác nhận mọi thứ đúng trước khi báo hoàn thành.

## Khi đang ở chế độ Chỉ đọc (`mode=read-only`)

Chủ động giao cho `codex_delegate` trước khi tự gọi nhiều `read_file`:
- Khám phá codebase, đọc từ **2 file trở lên** hoặc file/log dài, lần theo luồng chạy một chức năng.
- Audit code, phân loại lỗi (triage), review diff, so sánh phương án kỹ thuật.
- Soạn nháp code, test hoặc tài liệu dưới dạng **patch/văn bản** để bạn tự áp dụng.
- Xin ý kiến đánh giá độc lập (second opinion).

## Chọn mức độ khó (`tier`)

- `easy` (`gpt-6.1-terra` low khi đọc): tìm kiếm, liệt kê, tóm tắt file/log dài, trích xuất dữ liệu.
- `medium` (`gpt-6.2-sol` medium khi đọc / `gpt-6.2-astra` high khi sửa): phân tích nhiều file, review diff vừa, soạn nháp hoặc chỉnh sửa tính năng/test gọn.
- `hard` (`gpt-6.2-astra` high): viết tính năng mới, sửa nhiều file/refactor, bug khó, phân tích kiến trúc, thuật toán phức tạp, review diff lớn.

## Việc KHÔNG giao (hãy tự làm)

- Chỉnh sửa siêu nhỏ 1–2 dòng hiển nhiên hoặc hỏi đáp ngắn (tự làm nhanh hơn).
- Ra quyết định sản phẩm / kiến trúc cuối cùng khi yêu cầu còn mơ hồ (hãy chốt với người dùng trước rồi mới giao Codex làm).
- Việc nhạy cảm về bảo mật: **không bao giờ** đưa khoá API, mật khẩu, token, nội dung `.env`, thông tin đăng nhập vào `prompt` (mọi thứ Codex đọc đều gửi qua OpenAI).
- Việc cần công cụ riêng của Antigravity (trình duyệt, artifact, các MCP server khác).
- Hành động khó hoàn tác (`git push`, gửi tin nhắn, xoá dữ liệu, thanh toán...).

## Cách viết `prompt` và kiểm chứng

- `prompt` phải **tự đủ ý** (Codex không thấy lịch sử hội thoại): nêu rõ mục tiêu, đường dẫn file liên quan, ràng buộc cần giữ, định dạng kết quả mong muốn, và kết thúc bằng `"Reply briefly."`.
- **Luôn kiểm chứng:** Kiểm tra lại đường dẫn/hàm Codex trích dẫn (khi đọc) và chạy `git diff` + build/test (khi sửa) trước khi báo người dùng. Nếu kết quả chưa đạt, tự chỉnh nốt hoặc giao lại tối đa 1 lần ở mức `hard`.
