# Hướng dẫn Deploy Miễn phí 0đ & Tự động cập nhật (Vercel + Render + Neon Postgres)

Phương án này chạy **100% miễn phí**, không yêu cầu thẻ tín dụng và không giới hạn khu vực Việt Nam:
- **Web Portal (`web-portal/`)** → **Vercel** (`https://web-sieu-thi-ai.vercel.app`), tự động deploy khi push `main`.
- **Backend API (`backend/Supermarket.API/`) & AI Service (`ai-service/`)** → **Render Free** (Docker, region Singapore), tự động build & deploy khi push `main` theo file [render.yaml](../render.yaml).
- **Database (`SupermarketO2ODb`)** → **Neon PostgreSQL Free** (region Singapore, không cần SQL Server).

---

## Bước 1: Tạo Database PostgreSQL miễn phí trên Neon
1. Truy cập **https://neon.tech** → đăng nhập bằng tài khoản **GitHub** (`Doanxuannam05`).
2. Bấm **Create Project**:
   - **Project name**: `winmart-o2o`
   - **Region**: chọn **AWS Asia Pacific (Singapore)** (`aws-ap-southeast-1`) cho tốc độ nhanh.
3. Trong màn hình tổng quan dự án vừa tạo, bấm **Connect** → copy toàn bộ chuỗi **Connection string** (dạng `postgresql://neondb_owner:...@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`).

---

## Bước 2: Tạo 2 Service Backend & AI trên Render (1 bấm bằng Blueprint)
1. Truy cập **https://dashboard.render.com/blueprints** → đăng nhập bằng tài khoản **GitHub** (`Doanxuannam05`).
2. Bấm **New Blueprint Instance** → chọn repo **`Doanxuannam05/web-sieu-thi-AI`** → nhánh **`main`**.
3. Render sẽ tự đọc file [render.yaml](../render.yaml) và hiện 2 ô biến cần nhập:
   - **`DATABASE_URL`**: dán nguyên chuỗi Connection string của **Neon** ở Bước 1.
   - **`GEMINI_API_KEY`**: dán API key Gemini (hoặc nhập `placeholder` nếu muốn chạy chế độ AI fallback cục bộ).
4. Bấm **Apply** và chờ khoảng 3–5 phút để Render build 2 Docker service (`supermarket-ai-service` và `supermarket-backend-api`).
   - Ngay khi khởi động, Backend tự tạo toàn bộ bảng trên Neon và nạp đủ **10 danh mục + 48 sản phẩm + 48 ảnh thật + tài khoản mẫu**.

---

## Bước 3: Gắn link Backend vào Vercel & Mobile App
1. Sau khi `supermarket-backend-api` hiện trạng thái **Live**, copy URL HTTPS của nó (dạng `https://supermarket-backend-api.onrender.com`).
2. Mở **Vercel Dashboard → `web-sieu-thi-ai` → Settings → Environment Variables**:
   - Thêm biến `VITE_API_URL` với giá trị `https://<ten-service-backend>.onrender.com/api` (tích chọn `Production` & `Preview`) → **Save**.
   - Vào tab **Deployments** → chọn dấu `...` ở bản mới nhất → **Redeploy** (hoặc gửi link đó cho trợ lý AI để gắn và Redeploy giúp bạn).
3. Nếu dùng Mobile App Expo, cập nhật `mobile-app/.env`:
   ```env
   EXPO_PUBLIC_API_URL=https://<ten-service-backend>.onrender.com/api
   ```

> **Lưu ý gói Free của Render**: Sau 15 phút không có người truy cập, Backend có thể tự ngủ; lần mở đầu tiên sau khi ngủ sẽ mất khoảng 30–50 giây để đánh thức lại (những lần tiếp theo phản hồi bình thường).
