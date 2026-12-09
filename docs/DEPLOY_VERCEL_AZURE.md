# Hướng dẫn triển khai & Tự động cập nhật (Vercel + Azure for Students)

Kiến trúc triển khai theo **Phương án 1**:
- **Web Portal (`web-portal/`)** → Deploy trên **Vercel**, tự động build & deploy lại mỗi khi `push` lên GitHub (`main`).
- **Backend API (`backend/Supermarket.API/`) + AI Service (`ai-service/`)** → Chạy Docker trên **Azure Container Apps**, tự động cập nhật khi có thay đổi qua GitHub Actions ([deploy-azure.yml](../.github/workflows/deploy-azure.yml)).
- **Database** → **Azure SQL Database** (`SupermarketO2ODb`).

---

## Phần 1: Web Portal trên Vercel (đã kết nối GitHub tự động cập nhật)
- Mọi lần bạn hoặc thành viên merge/push code mới vào nhánh `main`, Vercel sẽ tự động build thư mục `web-portal` theo cấu hình [vercel.json](../web-portal/vercel.json) và cập nhật website production.
- Mọi Pull Request / nhánh phụ được push lên GitHub cũng tự động tạo link **Preview** để test trước.

---

## Phần 2: Khởi tạo Azure for Students (chạy 1 lần duy nhất)

### Bước 1: Cài & đăng nhập Azure CLI trên Windows
```powershell
winget install -e --id Microsoft.AzureCLI
az login
```
*(Đăng nhập bằng tài khoản Microsoft đã kích hoạt gói **Azure for Students**)*

### Bước 2: Chạy script khởi tạo trọn gói
Mở PowerShell tại thư mục gốc dự án `d:\O D\NAM4\DATN`:
```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup-azure-student.ps1 -GeminiApiKey "AIza..."
```
*(Nếu không dùng Gemini API ngay, có thể bỏ tham số `-GeminiApiKey` để dùng chế độ fallback cục bộ.)*

Script sẽ tự động tạo:
1. **Azure SQL Server + Database `SupermarketO2ODb`** (ưu tiên gói Free limit offer, tự fallback sang Basic nếu hết quota free).
2. **Azure Container Registry (ACR)** và build sẵn 2 Docker image từ `ai-service/` và `backend/Supermarket.API/`.
3. **2 Container Apps**: `supermarket-ai-service` (internal port `8000`) và `supermarket-backend-api` (HTTPS external port `8080`, tự seed đủ 10 danh mục + 48 sản phẩm + tài khoản mẫu khi khởi động lần đầu).
4. **Service Principal** để GitHub Actions tự động deploy về sau.

### Bước 3: Nối Web Vercel & Mobile App vào Backend Azure
Lấy URL `https://<ten-app>.azurecontainerapps.io/api` mà script vừa in ra:
1. Vào **Vercel Dashboard → Project `web-sieu-thi-ai` → Settings → Environment Variables**:
   - Key: `VITE_API_URL`
   - Value: `https://<ten-app>.azurecontainerapps.io/api`
   - Chọn `Production` & `Preview` → **Save** → vào tab **Deployments** bấm **Redeploy** bản mới nhất để Vite nhận URL mới.
2. Cập nhật `mobile-app/.env`:
   ```env
   EXPO_PUBLIC_API_URL=https://<ten-app>.azurecontainerapps.io/api
   ```

### Bước 4: Bật tự động cập nhật Backend & AI khi push code
Vào GitHub Repo → **Settings → Secrets and variables → Actions → New repository secret**, tạo 3 secret từ kết quả của script Bước 2:
- `ACR_NAME`
- `AZURE_RESOURCE_GROUP`
- `AZURE_CREDENTIALS` (dán nguyên khối JSON)

Từ lúc này trở đi, cứ push code mới lên `main`:
- Sửa `web-portal/**` → Vercel tự cập nhật Web.
- Sửa `backend/**` hoặc `ai-service/**` → GitHub Actions tự build Docker image mới và cập nhật lên Azure Container Apps.
