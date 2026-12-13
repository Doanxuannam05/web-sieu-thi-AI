# 🛒 Hệ Thống Quản Lý & Bán Hàng Siêu Thị Đa Chi Nhánh (O2O) Tích Hợp AI

![.NET](https://img.shields.io/badge/.NET-10.0-512BD4?logo=dotnet)
![EF Core](https://img.shields.io/badge/EF%20Core-10.0-512BD4)
![SQL Server](https://img.shields.io/badge/SQL%20Server-2022-CC2927?logo=microsoftsqlserver)
![React](https://img.shields.io/badge/Web%20SPA-React%20%2F%20Next.js-61DAFB?logo=react)
![React Native](https://img.shields.io/badge/Mobile%20App-React%20Native%20(Expo)-000020?logo=expo)
![Python](https://img.shields.io/badge/AI%20Service-FastAPI-009688?logo=fastapi)
![Docker](https://img.shields.io/badge/Deployment-Docker%20Compose-2496ED?logo=docker)

> **Đề tài Khóa luận Tốt nghiệp:** Xây dựng hệ thống quản lý và bán hàng cho chuỗi siêu thị đa chi nhánh theo mô hình **O2O (Online-to-Offline)** kết hợp **Trí tuệ nhân tạo (AI)** gợi ý sản phẩm và lên thực đơn thông minh gắn liền với tồn kho thực tế.

> [!NOTE]
> **Lưu ý khi truy cập website demo:**
> - **Web Khách hàng:** https://web-sieu-thi-ai.vercel.app
> - **Cửa hàng / POS:** https://web-sieu-thi-ai.vercel.app/store
> - **Quản trị Admin:** https://web-sieu-thi-ai.vercel.app/admin
> - **Backend API:** https://supermarket-backend-api-8tto.onrender.com
> - **AI Service:** https://supermarket-ai-service.onrender.com
>
> Hệ thống Backend API & AI Service được triển khai trên gói **Render Free** (kết hợp **Neon PostgreSQL** và **Vercel**), nên nếu sau 15 phút không có người truy cập, server sẽ tạm nghỉ để tiết kiệm tài nguyên. Ở lần mở đầu tiên, vui lòng **đợi khoảng 30s–40s** để API khởi động và tải dữ liệu (nếu chưa thấy danh sách sản phẩm ngay, hãy chờ vài chục giây rồi bấm **Thử lại** hoặc tải lại trang). Sau khi server đã thức, mọi thao tác sẽ phản hồi mượt ngay lập tức.

---

## 📌 1. Tổng quan & Điểm nổi bật

Khác với các website thương mại điện tử thông thường, hệ thống giải quyết trực tiếp **3 bài toán đặc thù nhất của ngành bán lẻ siêu thị**:

1. **Quản lý kho theo Lô hàng & Hạn sử dụng (FEFO):**
   - Nhập/xuất kho theo từng mã lô (`BatchCode`), ngày sản xuất (`NSX`), hạn sử dụng (`HSD`).
   - Tự động trừ tồn kho theo nguyên tắc **FEFO (First Expired, First Out)** — ưu tiên xuất lô sắp hết hạn trước.
   - Chống lỗi âm kho khi có nhiều giao dịch đồng thời bằng cơ chế **Optimistic Concurrency (`RowVersion`)** kết hợp **Unit of Work Transaction**.
   - Tự động cảnh báo hàng cận date để Quản lý chi nhánh tạo mã giảm giá xả kho.
2. **Đồng bộ dữ liệu O2O (POS tại quầy & Mobile App):**
   - Khách hàng mua trực tiếp tại siêu thị (POS) và đặt hàng trên ứng dụng di động (Online) dùng chung một quỹ tồn kho theo từng chi nhánh.
   - Tích hợp **Số điện thoại** làm khóa liên kết thẻ thành viên: khách mua tại quầy chưa tải App vẫn được tích điểm; khi tải App và đăng ký đúng SĐT đó, toàn bộ điểm thưởng và lịch sử hóa đơn sẽ tự động đồng bộ.
3. **Module AI 3 lớp giải quyết bài toán doanh thu:**
   - **Lớp 1 (Market Basket Analysis):** Gợi ý sản phẩm mua kèm theo giỏ hàng bằng thuật toán **Apriori / FP-Growth**.
   - **Lớp 2 (Cá nhân hóa & Cold-start):** Gợi ý theo lịch sử mua sắm và thẻ nhu cầu ban đầu (*Eat Clean, Gia đình có trẻ nhỏ, Nấu ăn nhanh...*).
   - **Lớp 3 (AI Trợ lý đi chợ):** Tích hợp LLM (Gemini API) đọc trực tiếp tồn kho thực tế tại chi nhánh khách chọn để lên thực đơn theo ngân sách và thêm toàn bộ nguyên liệu vào giỏ hàng chỉ với 1 chạm.

---

## 🏗️ 2. Kiến trúc hệ thống

Hệ thống Backend được xây dựng theo kiến trúc phân lớp chuẩn **N-Layer Architecture** trên nền tảng **ASP.NET Core 10**, kết hợp **AI Microservice (Python FastAPI)** chạy chung trong mạng nội bộ Docker.

```text
+-----------------------------------+      +-----------------------------------+
|      1A. Web Frontend SPA         |      |        1B. Mobile App             |
| (Admin, Store Manager, POS Staff) |      | (Customer O2O & Staff Scanner)    |
+-----------------+-----------------+      +-----------------+-----------------+
                  |                                          |
                  +--------------------+---------------------+
                                       | HTTP Request + JWT (Role, BranchId)
                                       v
+------------------------------------------------------------------------------+
|                         2. Middleware Pipeline                               |
|        (GlobalException, RequestTiming, CORS, Auth, BranchPolicy)            |
+--------------------------------------+---------------------------------------+
                                       |
                                       v
+------------------------------------------------------------------------------+
|                   3. Controllers (API Presentation Layer)                    |
| (AuthController, ProductsController, InventoryController, OrdersController..) |
+-----------------------+-----------------------------------+------------------+
                        |                                   |
                        v                                   v
+---------------------------------------+   +----------------------------------+
|     4. DTOs (Data Transfer Objects)   |   | 5. Services (Business Logic-BLL) |
| (Validation, Request/Response Models) |   | (OrderService, InventoryService, |
+---------------------------------------+   |  ReportService, AiService...)    |
                                            +--------+----------------+--------+
                                                     |                |
                              HTTP Internal (JSON)   |                |
                        +----------------------------+                |
                        v                                             v
+---------------------------------------+   +----------------------------------+
|        AI Service (FastAPI)           |   | 6. Repositories (DAL) + UoW      |
| - Apriori / FP-Growth (Mua kèm)       |   | (BatchRepo, OrderRepo, UoW...)   |
| - LLM Meal Planner (Gắn tồn kho)      |   +-----------------+----------------+
+---------------------------------------+                     |
                                                              v
                                            +----------------------------------+
                                            | Entity Framework Core 10         |
                                            |          (AppDbContext)          |
                                            +-----------------+----------------+
                                                              |
                                                              v
                                            +----------------------------------+
                                            |   Microsoft SQL Server 2022      |
                                            |            (Docker)              |
                                            +----------------------------------+
```

---

## 🛠️ 3. Công nghệ sử dụng (Tech Stack)

| Thành phần | Công nghệ / Thư viện | Mục đích sử dụng |
| :--- | :--- | :--- |
| **Backend Core** | ASP.NET Core 10 Web API | Xây dựng RESTful API, phân quyền JWT & RBAC |
| **ORM & Database** | Entity Framework Core 10, SQL Server 2022 | Quản lý dữ liệu quan hệ, Transaction, Optimistic Concurrency |
| **Validation & Excel** | FluentValidation, ClosedXML | Kiểm soát dữ liệu DTO, xuất báo cáo doanh thu Excel nhiều sheet |
| **Web Portal (SPA)** | React / Next.js + Tailwind CSS | Giao diện quản trị (Admin, Quản lý) & màn hình thu ngân POS |
| **Mobile App** | React Native (Expo), `expo-camera`, `expo-secure-store` | App khách hàng đi chợ O2O, thẻ QR thành viên, nhân viên quét mã vạch |
| **AI Service** | Python 3.11, FastAPI, `mlxtend`, Google Gemini API | Chạy thuật toán Apriori và trợ lý AI lên thực đơn |
| **Hạ tầng (DevOps)** | Docker, Docker Compose | Đóng gói đồng bộ SQL Server, .NET API và Python AI Service |

---

## 👥 4. Phân quyền & Chức năng chi tiết (4 Roles)

### 4.1. Phân bổ giao diện theo nền tảng
- **Web SPA:** Dành cho **Admin**, **Quản lý cửa hàng** và **Nhân viên thu ngân (POS)**.
- **Mobile App:** Dành cho **Khách hàng** (chính) và **Nhân viên kho/quầy** (chế độ quét mã vạch kiểm tra giá/kiểm kho nhanh).

### 4.2. Chi tiết chức năng từng Role

#### 1. Admin (Quản trị chuỗi siêu thị)
- **Quản lý chi nhánh:** Thêm, sửa, tạm ngưng hoạt động các chi nhánh siêu thị (kèm địa chỉ, tọa độ).
- **Quản lý Danh mục gốc (Master Data):** Tạo và chuẩn hóa thông tin sản phẩm gốc (Mã vạch, tên, danh mục, đơn vị tính, giá niêm yết) để toàn chuỗi sử dụng đồng bộ, tránh trùng lặp.
- **Quản trị tài khoản & Nâng cấp Role (RBAC):** Xem danh sách nhân sự toàn hệ thống, nâng cấp vai trò (ví dụ: `Staff` $\rightarrow$ `StoreManager`), điều chuyển chi nhánh công tác và tự động thu hồi `RefreshToken` cũ để áp dụng quyền mới ngay lập tức.
- **Báo cáo & Thống kê:** Dashboard so sánh doanh thu/lợi nhuận giữa các chi nhánh; **xuất báo cáo doanh thu hàng tháng ra file Excel (`.xlsx`)** gồm nhiều sheet (Tổng hợp chuỗi, Chi tiết chi nhánh, Top sản phẩm).

#### 2. Quản lý cửa hàng (Cấp chi nhánh - gắn `BranchId`)
- **Nhập & Xuất kho theo lô:** Nhập hàng từ Master Data kèm *Số lô, NSX, HSD, Giá nhập*; xuất hủy hàng hỏng/hết hạn hoặc điều chuyển nội bộ.
- **Kiểm kho hàng tuần:** Tạo phiếu kiểm kê, đối chiếu số lượng tồn trên máy (`SystemQuantity`) và thực đếm (`ActualQuantity`), chốt phiếu để hệ thống tự động cân bằng tồn kho và lưu vết lịch sử.
- **Quản lý giá & Khuyến mãi chi nhánh:** Bật/tắt trạng thái kinh doanh sản phẩm tại chi nhánh; phát hành **Mã giảm giá (Voucher)** theo dịp lễ hoặc **Voucher xả hàng cận date**.
- **Giám sát cửa hàng:** Theo dõi doanh thu theo ngày/ca làm việc của thu ngân tại chi nhánh mình quản lý.

#### 3. Nhân viên bán hàng (Thu ngân POS & Kho vận)
- **Bán hàng tại quầy (POS):** Quét mã vạch sản phẩm bằng máy quét hoặc camera để tra giá/tồn kho nhanh và tạo hóa đơn.
- **Thanh toán & Tích điểm SĐT:** Nhập SĐT hoặc quét **mã QR thành viên** từ Mobile App của khách để cộng điểm thưởng, đổi điểm giảm giá và xuất hóa đơn.
- **Xử lý đơn Online:** Tiếp nhận đơn khách đặt trên Mobile App tại chi nhánh $\rightarrow$ soạn hàng $\rightarrow$ bàn giao vận chuyển hoặc giao tại quầy (Click & Collect).
- **Kiểm tra nhanh (trên Mobile App):** Quét mã vạch ngay tại kệ hàng để xem giá bán hiện hành, khuyến mãi và số lượng tồn kho.

#### 4. Người dùng (Khách hàng - Mobile App)
- **Tài khoản & Thẻ thành viên:** Đăng ký/đăng nhập gắn với SĐT; hiển thị **mã QR thành viên** để quét tích điểm khi đi siêu thị trực tiếp.
- **Chọn chi nhánh mua sắm:** Chọn siêu thị gần nhất để xem đúng giá khuyến mãi và tình trạng còn hàng thực tế.
- **Mua sắm O2O:** Tìm kiếm sản phẩm, quản lý giỏ hàng, áp dụng mã giảm giá/đổi điểm thưởng, đặt giao hàng tận nơi hoặc nhận tại quầy.
- **Lịch sử & Trợ lý AI:** Xem lại lịch sử cả đơn Online lẫn hóa đơn mua trực tiếp tại quầy; nhận gợi ý mua kèm và dùng **AI lên thực đơn theo ngân sách**.

---

## 📁 5. Cấu trúc thư mục dự án

```text
Supermarket-O2O-AI/
├── docker-compose.yml                 # Khởi chạy đồng bộ SQL Server, Backend API, AI Service
├── README.md
│
├── backend/                           # ASP.NET Core 10 Web API (N-Layer)
│   └── Supermarket.API/
│       ├── Controllers/               # Tầng 3: Auth, Products, Inventory, Orders, Reports, Ai...
│       ├── Middlewares/               # Tầng 2: GlobalException, RequestTiming
│       ├── DTOs/                      # Tầng 4: Request/Response DTOs & Validators
│       ├── Services/                  # Tầng 5: Business Logic Layer (Interfaces & Implementations)
│       ├── Repositories/              # Tầng 6: Data Access Layer & IUnitOfWork
│       ├── Entities/                  # Các bảng ánh xạ EF Core 10
│       ├── Data/                      # AppDbContext, Migrations, SeedData
│       ├── appsettings.json
│       └── Dockerfile
│
├── ai-service/                        # Python FastAPI Microservice
│   ├── app/
│   │   ├── main.py                    # FastAPI Endpoints (/recommend, /meal-plan)
│   │   ├── apriori_engine.py          # Huấn luyện & suy luận luật kết hợp mua kèm
│   │   └── llm_planner.py             # Tích hợp Gemini API + lọc tồn kho thực tế
│   ├── requirements.txt
│   └── Dockerfile
│
├── web-portal/                        # React / Next.js SPA (Admin, Manager, POS)
│   ├── src/
│   │   ├── pages/                     # Dashboard, MasterData, Inventory, POS, Reports
│   │   ├── components/
│   │   ├── services/                  # Axios instance + JWT Interceptor
│   │   └── store/
│   └── package.json
│
└── mobile-app/                        # React Native (Expo)
    ├── src/
    │   ├── screens/                   # Home, Cart, MemberQR, AiAssistant, StaffScanner
    │   ├── components/
    │   ├── services/                  # API Client + expo-secure-store
    │   └── navigation/
    └── package.json
```

---

## 🗄️ 6. Thiết kế Cơ sở dữ liệu cốt lõi (Core Entities)

Các bảng chính trong SQL Server 2022 quản lý qua EF Core 10:

- `Branches`: Thông tin các chi nhánh siêu thị.
- `Users` & `RefreshTokens`: Thông tin tài khoản, `Role`, `BranchId` (nullable), `PhoneNumber` (Unique), `SecurityStamp`.
- `Products` & `Categories`: Danh mục sản phẩm gốc toàn chuỗi (Master Data).
- `InventoryBatches`: Quản lý tồn kho chi tiết theo `BranchId`, `ProductId`, `BatchCode`, `ManufactureDate`, `ExpiryDate`, `QuantityRemaining`, `RowVersion`.
- `InventoryTransactions` & `StockAudits`: Lịch sử nhập/xuất/hủy hàng và phiếu kiểm kho hàng tuần.
- `Orders` & `OrderItems`: Đơn hàng phân biệt `OrderChannel` (`POS` / `Online`), liên kết trừ kho từ `InventoryBatches`.
- `Vouchers`: Mã giảm giá theo chi nhánh, thời gian áp dụng, loại khuyến mãi (Dịp lễ / Xả hàng cận date).
- `CustomerLoyalties` & `PointTransactions`: Quỹ điểm thưởng gắn với SĐT khách hàng.

---

## 🚀 7. Hướng dẫn cài đặt & Khởi chạy

### Yêu cầu môi trường
- [Docker Desktop](https://www.docker.com/products/docker-desktop/)
- [.NET 10 SDK](https://dotnet.microsoft.com/) (nếu chạy local không qua Docker)
- [Node.js 20+](https://nodejs.org/) & Expo CLI (cho Web SPA và Mobile App)

### Bước 1: Clone dự án & Cấu hình biến môi trường
```bash
git clone https://github.com/<your-username>/Supermarket-O2O-AI.git
cd Supermarket-O2O-AI
```

Tạo file `.env` ở thư mục gốc:
```env
# Database
SA_PASSWORD=YourStrong@Passw0rd2026
DB_NAME=SupermarketO2ODb

# JWT Configuration
JWT_SECRET_KEY=SuperSecretKeyForGraduationThesisSupermarketO2O2026!
JWT_ISSUER=SupermarketAPI
JWT_AUDIENCE=SupermarketClients

# AI Service
GEMINI_API_KEY=your_gemini_api_key_here
```

### Bước 2: Khởi chạy Backend, SQL Server & AI Service bằng Docker Compose
```bash
docker-compose up -d --build
```
- **Backend API (Swagger UI):** `http://localhost:5000/swagger`
- **AI Service (FastAPI Docs):** `http://localhost:8000/docs` *(chỉ mở trong mạng nội bộ hoặc local debug)*
- **SQL Server 2022:** `localhost,1433`

### Bước 3: Chạy Migration & Seed Data mẫu
```bash
cd backend/Supermarket.API
dotnet ef database update
```
*(Hệ thống sẽ tự động tạo sẵn 2 chi nhánh mẫu, tài khoản Admin/Quản lý/Nhân viên và danh mục sản phẩm mẫu để kiểm thử).*

### Bước 4: Khởi chạy Web Portal (SPA)
```bash
cd web-portal
npm install
npm run dev
```
Truy cập tại: `http://localhost:3000`

### Bước 5: Khởi chạy Mobile App (Expo)
```bash
cd mobile-app
npm install
npx expo start
```
Dùng ứng dụng **Expo Go** trên điện thoại (chung mạng Wi-Fi với máy tính) để quét mã QR và trải nghiệm trực tiếp.

---

## 📅 8. Lộ trình phát triển (Roadmap)

- [x] **Giai đoạn 1:** Thiết kế kiến trúc N-Layer, dựng Docker Compose, Database ERD & phân quyền JWT `(Role, BranchId)`.
- [ ] **Giai đoạn 2:** Hoàn thiện nghiệp vụ Kho FEFO, Kiểm kho tuần, POS tại quầy & Xuất báo cáo Excel trên Web SPA.
- [ ] **Giai đoạn 3:** Phát triển Mobile App (React Native) cho Khách hàng (O2O, QR thành viên) & Nhân viên (Quét mã vạch).
- [ ] **Giai đoạn 4:** Tích hợp AI Service (Apriori mua kèm + LLM lên thực đơn gắn tồn kho), kiểm thử tải & hoàn thiện báo cáo khóa luận.

---
