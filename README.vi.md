# Codex Router IDE Extension (cho Antigravity IDE)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Antigravity IDE](https://img.shields.io/badge/Antigravity%20IDE-2.9.0%2B-blueviolet)](#yêu-cầu)

[English](README.md) | **Tiếng Việt**

Tiện ích VS Code (`.vsix`) cho **Antigravity IDE 2.9.0+** **kèm UI Plugin (MCP App)** cho **Antigravity Desktop (2.0)**: giúp agent của Antigravity tự động giao các công việc đọc, tìm kiếm, phân tích, review và soạn nháp cho **Codex CLI** (mặc định **chỉ đọc**) để tiết kiệm hạn mức Antigravity, đồng thời cung cấp bảng điều khiển song ngữ để bật/tắt công tắc và theo dõi hạn mức hai bên theo thời gian thực.

Kho mã nguồn: [beeknoee/codex-router-ide-extension](https://github.com/beeknoee/codex-router-ide-extension) · Dựa trên ý tưởng và bộ script lõi của [beeknoee/codex-router](https://github.com/beeknoee/codex-router) (MIT).

<p align="center">
  <img src="docs/preview.png" alt="Bảng điều khiển Codex Router" width="360" />
</p>

## Tính năng chính

- **Công cụ `codex_delegate` (MCP stdio):** Tự động đăng ký cho agent Antigravity thông qua plugin đóng kèm (`contributes.antigravityPlugins`, đồng thời tự đồng bộ sang `~/.gemini/config/plugins/codex-router/` khi kích hoạt để hoạt động ở mọi workspace). Nhận `tier` (`easy` | `medium` | `hard`), `prompt`, `task`, `cwd`. **Không có tham số bật quyền sửa file.**
- **Luật phân việc tự động (`rules/AGENTS.md`):** Hướng dẫn agent tự giao các việc đọc/phân tích/soạn nháp nặng (> ~3k token), chọn 3 tầng độ khó, gom câu hỏi để tối ưu chi phí cố định (~20k token input/lần gọi), luôn kiểm chứng lại trích dẫn của Codex và không đưa bí mật vào prompt.
- **Bảng điều khiển ở thanh bên (Sidebar Webview):**
  - **Giao diện song ngữ (`EN` / `VI`):** Tự động nhận theo ngôn ngữ IDE (mặc định tiếng Anh cho người dùng toàn cầu) kèm nút chuyển nhanh `EN` / `VI` ngay trên thanh tiêu đề bảng điều khiển.
  - **Hội thoại đang chọn:** Hiển thị tên thật của cuộc trò chuyện (tự động nhảy theo cuộc trò chuyện vừa nhắn tin gần nhất).
  - **4 công tắc:**
    - **Codex bật / tắt** *(mọi hội thoại)*: tắt cứng không gửi gì cho Codex.
    - **Ưu tiên Codex** *(theo hội thoại)*: chèn ghi chú ẩn qua hook `PreInvocation` (đúng **1 lần mỗi lượt** ở `invocationNum === 0`) khi Codex đang bật, khuyến khích agent giao nhiều việc hơn kể cả mức `hard`.
    - **Tự tắt ≤ 20%** *(mọi hội thoại)*: tự tạm dừng khi hạn mức 5 giờ của Codex còn ≤ ngưỡng giữ lại (mặc định 20%), tự bật lại khi hạn mức đặt lại. Tắt công tắc này nếu muốn dùng hết hạn mức.
    - **Chế độ Đọc / Sửa** *(theo hội thoại, mặc định Chỉ đọc)*: chỉ người dùng mới bật được chế độ Sửa (`-s workspace-write`), khi bật sẽ tự động ưu tiên model mạnh (`gpt-6.2-astra` high cho `hard`/`medium`, `gpt-6.2-sol` high cho `easy`).
  - **Thanh Quota (có nút thu gọn / mở rộng `▴` / `▾` và chế độ thu gọn `Short`):**
    - Tự động nhấp nháy chữ **Quota** màu vàng (≤ 20%) hoặc đỏ (≤ 10%) khi mốc 5 giờ hoặc Tuần sắp hết.
    - **Codex:** mốc 5 giờ và Tuần trực tiếp (qua `codex app-server`, tự fallback `~/.codex/sessions` khi offline), kèm gói, icon đồng hồ, nút **Login / Logout** và nút hiển thị **số lượt reset quota trong kho (`0`, `1`, ...)** kèm popup xác nhận reset ngay trong bảng.
    - **Antigravity:** mốc 5 giờ và Tuần cho 2 nhóm model (Gemini và Model bên thứ 3 `3P`, đọc từ `agy usage --json`), xử lý mốc năm 1970 là "chưa bắt đầu tính".
  - **Bảng token Codex (realtime):** hiển thị lệnh Codex đang chạy kèm bộ đếm giây tức thì, thống kê theo từng model từ `~/.gemini/codex-router/ledger.jsonl` (token mới = `max(0, input − cached) + output`, token cache, số lần gọi), lọc theo hội thoại hoặc xem tất cả.
- **Thanh trạng thái (Status Bar):** Hiển thị ngắn gọn (ví dụ `Codex 5h 83%`, `Codex: Đã tắt`, `Codex: Tạm dừng`), kèm `(chưa đăng nhập)` hoặc `(chưa cài Codex)` khi cần. Bấm vào để mở bảng bên.

## Yêu cầu

- **Antigravity IDE 2.9.0+** (Windows 11; các hệ điều hành khác chưa được kiểm thử trực tiếp).
- **Node.js 18 trở lên** trong `PATH`.
- **Codex CLI** đã cài và đăng nhập:

```powershell
npm i -g @openai/codex
codex login
```

## Cài đặt

### Cho Antigravity IDE (từ file `.vsix`)

Tải file `codex-router-0.4.2.vsix` mới nhất tại mục [Releases](https://github.com/beeknoee/codex-router-ide-extension/releases/latest), sau đó cài đặt bằng lệnh:

```powershell
antigravity-ide --install-extension codex-router-0.4.2.vsix
```

Hoặc trong Antigravity IDE: mở **Extensions** → dấu `...` → **Install from VSIX...** → chọn file `codex-router-0.4.2.vsix`, sau đó khởi động lại cửa sổ IDE để plugin agent và bảng điều khiển nạp đầy đủ.

### Cho Antigravity Desktop (2.0 — MCP App UI)

Chép thư mục `plugins/codex-router` vào `~/.gemini/config/plugins/codex-router` *(nếu bạn đã cài `.vsix` ở Antigravity IDE thì thư mục này đã được đồng bộ sẵn)*:

```powershell
git clone https://github.com/beeknoee/codex-router-ide-extension.git
Copy-Item -Path .\codex-router-ide-extension\plugins\codex-router -Destination "$env:USERPROFILE\.gemini\config\plugins\codex-router" -Recurse -Force
```

Sau đó mở **Codex Router** ngay trên Antigravity Desktop bằng nút **`+`** ở Side Pane bên phải hoặc mục **Codex Router** ở Sidebar bên trái.

### Tự build từ mã nguồn

```powershell
git clone https://github.com/beeknoee/codex-router-ide-extension.git
cd codex-router-ide-extension
npm install
npm run package
```

## Cấu hình

Mở **Settings** và tìm `Codex Router` (`codexRouter.*`):
- `codexRouter.language` (mặc định `auto`): ngôn ngữ giao diện (`auto` | `en` | `vi`; `auto` tự nhận theo ngôn ngữ IDE).
- `codexRouter.reservePercent` (mặc định `20`): ngưỡng phần trăm hạn mức 5 giờ giữ lại cho người dùng (`0` = không tự tạm dừng).
- `codexRouter.easyModel`, `codexRouter.easyEffort` (mặc định `gpt-6.1-terra`, `low`).
- `codexRouter.mediumModel`, `codexRouter.mediumEffort` (mặc định `gpt-6.2-sol`, `medium`).
- `codexRouter.hardModel`, `codexRouter.hardEffort` (mặc định `gpt-6.2-astra`, `high`).

## Dữ liệu và an toàn

Toàn bộ cờ và sổ ghi nằm trong `~/.gemini/codex-router/`:
- `codex-off.txt` (`enabled` / `disabled` / `auto`)
- `codex-guard.txt` (`on` / `off`)
- `write-mode/<mã-hội-thoại>.txt` (`on` / `off`)
- `codex-priority/<mã-hội-thoại>.txt` (`on` / `off`)
- `ledger.jsonl`, `config.json`, `active-session.json`, `recent-sessions.json`

Các lớp bảo vệ:
1. **Mặc định chỉ đọc:** `codex-delegate.mjs` luôn chạy `-s read-only` trừ khi người dùng bật công tắc Sửa cho đúng hội thoại đó. Công cụ MCP không có tham số bật quyền sửa.
2. **Ràng buộc `cwd` theo workspace:** Hook `PreToolUse` luôn ghi đè `_session` và `_workspaces` bằng giá trị thật của Antigravity; máy chủ MCP từ chối mọi `cwd` nằm ngoài `workspacePaths` hoặc chạm tới `~/.gemini/codex-router`.
3. **Chặn agent tự sửa file cờ:** Hook `PreToolUse` từ chối mọi lệnh ghi/sửa file và lệnh terminal nhắm vào `~/.gemini/codex-router/`.
4. **An toàn shell trên Windows:** Giữ nguyên cơ chế lọc ký tự đặc biệt `" % & | < > ^` và dấu huyền khi gọi shim `codex.cmd`; prompt luôn truyền qua `stdin`.
5. **Quyền riêng tư:** Mọi nội dung gửi cho Codex đều đi qua OpenAI. Luật phân việc cấm agent đưa bí mật (`.env`, mật khẩu, token, khoá API) vào prompt.

## Hạn chế đã biết & những gì chưa làm được

- **Không có tỷ lệ % Antigravity so với Codex:** File `transcript.jsonl` của Antigravity không lưu số token, nên bảng chỉ thống kê token phía Codex và hiển thị thanh hạn mức riêng cho từng bên.
- **Không chèn chip/thẻ vào trong khung chat:** Antigravity IDE chưa có API chèn giao diện vào thanh nhập khung chat, nên giao diện được đặt ở thanh trạng thái và thanh bên (Activity Bar).
- **Chặn agent sửa cờ qua terminal không kín tuyệt đối:** Hook `PreToolUse` chặn kín các công cụ sửa file (`write_file`, `edit_file`...) thông qua đường dẫn chuẩn hoá, nhưng với `run_command` chỉ kiểm tra chuỗi lệnh (`CommandLine`). Một agent cố tình lách (như chạy script gián tiếp hoặc mã hoá chuỗi) vẫn có thể vượt qua lớp chặn terminal.
- **Hội thoại mới cần 1 lượt hoạt động để hiện trong dropdown:** Bảng điều khiển nhận danh sách hội thoại từ file `active-session.json` / `recent-sessions.json` do hook ghi lại; do đó một hội thoại hoàn toàn mới chưa gửi tin nào sẽ chưa xuất hiện trong danh sách chọn.
- **Độ tươi của hạn mức Codex:** Số liệu hạn mức Codex đọc từ `~/.codex/sessions`, nên chỉ mới đến lần chạy Codex gần nhất trên máy.
- **Phạm vi kiểm thử:** Được phát triển và kiểm thử trên Windows 11 với Antigravity IDE 2.9.0; chưa kiểm thử thực tế trên macOS hoặc Linux.

## Giấy phép

[MIT](LICENSE) © 2026 beeknoee.
