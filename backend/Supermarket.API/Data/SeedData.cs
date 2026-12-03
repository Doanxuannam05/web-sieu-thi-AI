using Microsoft.EntityFrameworkCore;
using Supermarket.API.Entities;

namespace Supermarket.API.Data;

public static class SeedData
{
    public static async Task InitializeAsync(AppDbContext context)
    {
        await context.Database.EnsureCreatedAsync();
        await EnsureSchemaUpToDateAsync(context);

        if (await context.Branches.AnyAsync())
        {
            await SyncDefaultStoreAccountsAsync(context);
            return;
        }

        // 1. Branches (WinMart Đà Nẵng)
        var branches = new List<Branch>
        {
            new()
            {
                Code = "CN01",
                Name = "WinMart Vincom Plaza Đà Nẵng",
                Address = "910A Ngô Quyền, Phường An Hải Bắc, Quận Sơn Trà, TP. Đà Nẵng",
                PhoneNumber = "02363912001",
                Latitude = 16.0715,
                Longitude = 108.2305,
                IsActive = true
            },
            new()
            {
                Code = "CN02",
                Name = "WinMart Hải Châu Đà Nẵng",
                Address = "255–257 Hùng Vương, Phường Vĩnh Trung, Quận Hải Châu, TP. Đà Nẵng",
                PhoneNumber = "02363888002",
                Latitude = 16.0678,
                Longitude = 108.2143,
                IsActive = true
            },
            new()
            {
                Code = "CN03",
                Name = "WinMart+ Nguyễn Văn Linh Đà Nẵng",
                Address = "128 Nguyễn Văn Linh, Phường Nam Dương, Quận Hải Châu, TP. Đà Nẵng",
                PhoneNumber = "02363654003",
                Latitude = 16.0606,
                Longitude = 108.2156,
                IsActive = true
            }
        };
        context.Branches.AddRange(branches);
        await context.SaveChangesAsync();

        var cn1 = branches[0];
        var cn2 = branches[1];
        var cn3 = branches[2];

        // 2. Users (Admin/Customer: "123456"; StoreManagers .ql / Staff .nv: "<prefix>1@")
        var passwordHash = BCrypt.Net.BCrypt.HashPassword("123456");
        var users = new List<User>
        {
            new()
            {
                FullName = "Nguyễn Quản Trị",
                Username = "admin.ql",
                Email = "admin@winmart-dn.vn",
                PhoneNumber = "0900000001",
                PasswordHash = passwordHash,
                Role = UserRole.Admin,
                BranchId = null,
                IsActive = true
            },
            new()
            {
                FullName = "Nguyễn Minh Anh",
                Email = "khachhang@winmart-dn.vn",
                PhoneNumber = "0909123456",
                PasswordHash = passwordHash,
                Role = UserRole.Customer,
                BranchId = cn1.Id,
                PreferenceTags = "Eat Clean,Nấu ăn nhanh",
                IsActive = true
            }
        };
        context.Users.AddRange(users);
        await context.SaveChangesAsync();

        await SyncDefaultStoreAccountsAsync(context);

        var customerUser = users.First(u => u.Role == UserRole.Customer);
        var staffUser = await context.Users.FirstAsync(u => u.Username == "lan.nv");
        var managerQ1 = await context.Users.FirstAsync(u => u.Username == "nam.ql");

        // 3. Categories
        var categories = new List<Category>
        {
            new() { Name = "Rau củ quả", Slug = "rau-cu-qua", Description = "Rau xanh, củ quả tươi sạch mỗi ngày", Icon = "🥬" },
            new() { Name = "Thịt & Hải sản", Slug = "thit-hai-san", Description = "Thịt heo, bò, gà và hải sản tươi sống", Icon = "🥩" },
            new() { Name = "Sữa & Trứng", Slug = "sua-trung", Description = "Sữa tươi, sữa chua, trứng gà sạch", Icon = "🥛" },
            new() { Name = "Đồ khô & Gia vị", Slug = "do-kho-gia-vi", Description = "Gạo, mì, bún, dầu ăn, gia vị nêm", Icon = "🍜" },
            new() { Name = "Đồ uống", Slug = "do-uong", Description = "Nước giải khát, trà, cà phê", Icon = "🧃" },
            new() { Name = "Bánh kẹo & Ăn vặt", Slug = "banh-keo", Description = "Bánh mì, snack, ngũ cốc", Icon = "🍞" }
        };
        context.Categories.AddRange(categories);
        await context.SaveChangesAsync();

        // 4. Products (Master Data)
        var products = new List<Product>
        {
            new() { Barcode = "8934563111011", Name = "Ức gà phi lê tươi 500g", CategoryId = categories[1].Id, Unit = "Khay", BasePrice = 52000, NutritionTags = "Eat Clean,Protein,Nấu ăn nhanh", Description = "Ức gà sạch đóng khay tiêu chuẩn VietGAP" },
            new() { Barcode = "8934563111028", Name = "Bông cải xanh Đà Lạt 400g", CategoryId = categories[0].Id, Unit = "Bông", BasePrice = 24000, NutritionTags = "Eat Clean,Rau xanh,Gia đình có trẻ nhỏ", Description = "Bông cải xanh tươi giòn giàu chất xơ" },
            new() { Barcode = "8934563111035", Name = "Cà chua bi hữu cơ 300g", CategoryId = categories[0].Id, Unit = "Hộp", BasePrice = 28000, NutritionTags = "Eat Clean,Salad,Nấu ăn nhanh", Description = "Cà chua bi ngọt thanh trồng thủy canh" },
            new() { Barcode = "8934563111042", Name = "Thịt ba rọi heo VietGAP 500g", CategoryId = categories[1].Id, Unit = "Khay", BasePrice = 85000, NutritionTags = "Gia đình,Truyền thống,Protein", Description = "Thịt ba rọi tươi cắt lát vừa ăn" },
            new() { Barcode = "8934563111059", Name = "Cá hồi phi lê Na Uy 300g", CategoryId = categories[1].Id, Unit = "Khay", BasePrice = 145000, NutritionTags = "Eat Clean,Gia đình có trẻ nhỏ,Omega-3", Description = "Cá hồi tươi nhập khẩu giàu Omega-3" },
            new() { Barcode = "8934563111066", Name = "Trứng gà ta sạch hộp 10 quả", CategoryId = categories[2].Id, Unit = "Hộp", BasePrice = 36000, NutritionTags = "Eat Clean,Gia đình có trẻ nhỏ,Nấu ăn nhanh", Description = "Trứng gà ta dinh dưỡng, vỏ sạch" },
            new() { Barcode = "8934563111073", Name = "Sữa tươi Vinamilk ít đường 1L", CategoryId = categories[2].Id, Unit = "Hộp", BasePrice = 34000, NutritionTags = "Gia đình có trẻ nhỏ,Bữa sáng,Eat Clean", Description = "Sữa tươi tiệt trùng 100% ít đường" },
            new() { Barcode = "8934563111080", Name = "Sữa chua không đường lốc 4 hộp", CategoryId = categories[2].Id, Unit = "Lốc", BasePrice = 29000, NutritionTags = "Eat Clean,Gia đình có trẻ nhỏ,Bữa sáng", Description = "Sữa chua lên men tự nhiên tốt cho tiêu hóa" },
            new() { Barcode = "8934563111097", Name = "Gạo ST25 thượng hạng túi 5kg", CategoryId = categories[3].Id, Unit = "Túi", BasePrice = 165000, NutritionTags = "Gia đình,Truyền thống,Tinh bột", Description = "Gạo thơm ST25 hạt dài dẻo mềm" },
            new() { Barcode = "8934563111103", Name = "Gạo lứt huyết rồng túi 1kg", CategoryId = categories[3].Id, Unit = "Túi", BasePrice = 42000, NutritionTags = "Eat Clean,Tinh bột tốt", Description = "Gạo lứt giàu dinh dưỡng cho người ăn kiêng" },
            new() { Barcode = "8934563111110", Name = "Mì ăn liền Hảo Hảo tôm chua cay (Lốc 5)", CategoryId = categories[3].Id, Unit = "Lốc", BasePrice = 22000, NutritionTags = "Nấu ăn nhanh,Tiện lợi", Description = "Mì tôm chua cay hương vị quen thuộc" },
            new() { Barcode = "8934563111127", Name = "Nước mắm Phú Quốc 500ml", CategoryId = categories[3].Id, Unit = "Chai", BasePrice = 48000, NutritionTags = "Gia đình,Gia vị", Description = "Nước mắm cá cơm nguyên chất 40 độ đạm" },
            new() { Barcode = "8934563111134", Name = "Dầu ô liu nguyên chất 250ml", CategoryId = categories[3].Id, Unit = "Chai", BasePrice = 79000, NutritionTags = "Eat Clean,Gia vị,Salad", Description = "Dầu ô liu Extra Virgin ép lạnh" },
            new() { Barcode = "8934563111141", Name = "Bánh mì nguyên cám gối 400g", CategoryId = categories[5].Id, Unit = "Gói", BasePrice = 32000, NutritionTags = "Eat Clean,Bữa sáng,Nấu ăn nhanh", Description = "Bánh mì sandwich nguyên cám giàu chất xơ" },
            new() { Barcode = "8934563111158", Name = "Nước cam ép nguyên chất 1L", CategoryId = categories[4].Id, Unit = "Hộp", BasePrice = 45000, NutritionTags = "Gia đình có trẻ nhỏ,Bữa sáng,Vitamin C", Description = "Nước cam ép 100% không thêm đường" },
            new() { Barcode = "8934563111165", Name = "Rau xà lách thủy canh 300g", CategoryId = categories[0].Id, Unit = "Gói", BasePrice = 19000, NutritionTags = "Eat Clean,Rau xanh,Salad", Description = "Xà lách giòn ngọt trồng thủy canh sạch" }
        };
        context.Products.AddRange(products);
        await context.SaveChangesAsync();

        // 5. BranchProducts & InventoryBatches (with FEFO & Near-expiry batches)
        var now = DateTime.UtcNow;
        var batches = new List<InventoryBatch>();
        var branchProducts = new List<BranchProduct>();

        foreach (var branch in branches)
        {
            for (int i = 0; i < products.Count; i++)
            {
                var p = products[i];
                branchProducts.Add(new BranchProduct
                {
                    BranchId = branch.Id,
                    ProductId = p.Id,
                    BranchPrice = null,
                    IsAvailable = true
                });

                // Batch 1: Near-expiry (expires in 3 to 6 days for fresh items, 20 days for dry goods)
                bool isFresh = p.CategoryId == categories[0].Id || p.CategoryId == categories[1].Id || p.CategoryId == categories[2].Id || p.CategoryId == categories[5].Id;
                batches.Add(new InventoryBatch
                {
                    BranchId = branch.Id,
                    ProductId = p.Id,
                    BatchCode = $"LOT-{branch.Code}-{p.Id:D3}-A",
                    ManufactureDate = now.AddDays(-5),
                    ExpiryDate = isFresh ? now.AddDays(3 + (i % 4)) : now.AddDays(25),
                    ImportPrice = Math.Round(p.BasePrice * 0.72m, 0),
                    QuantityImported = 25,
                    QuantityRemaining = 12 + (i % 8)
                });

                // Batch 2: Newer batch (expires later - FEFO will pick Batch 1 first!)
                batches.Add(new InventoryBatch
                {
                    BranchId = branch.Id,
                    ProductId = p.Id,
                    BatchCode = $"LOT-{branch.Code}-{p.Id:D3}-B",
                    ManufactureDate = now.AddDays(-1),
                    ExpiryDate = isFresh ? now.AddDays(18 + (i % 7)) : now.AddDays(180),
                    ImportPrice = Math.Round(p.BasePrice * 0.74m, 0),
                    QuantityImported = 50,
                    QuantityRemaining = 45
                });
            }
        }
        context.BranchProducts.AddRange(branchProducts);
        context.InventoryBatches.AddRange(batches);
        await context.SaveChangesAsync();

        // 6. Vouchers
        var vouchers = new List<Voucher>
        {
            new()
            {
                Code = "CHAOMUNG2026",
                Name = "Ưu đãi khai trương giảm 10%",
                BranchId = null,
                VoucherType = VoucherType.Holiday,
                DiscountType = DiscountType.Percentage,
                DiscountValue = 10,
                MinOrderAmount = 100000,
                MaxDiscountAmount = 50000,
                StartDate = now.AddDays(-10),
                EndDate = now.AddDays(60),
                UsageLimit = 500,
                IsActive = true
            },
            new()
            {
                Code = "XAKHODN-30",
                Name = "Xả hàng cận date WinMart Sơn Trà giảm 30%",
                BranchId = cn1.Id,
                VoucherType = VoucherType.NearExpiryClearance,
                DiscountType = DiscountType.Percentage,
                DiscountValue = 30,
                MinOrderAmount = 50000,
                MaxDiscountAmount = 40000,
                TargetProductId = products[0].Id,
                StartDate = now.AddDays(-1),
                EndDate = now.AddDays(5),
                UsageLimit = 100,
                IsActive = true
            },
            new()
            {
                Code = "GIAM20K",
                Name = "Giảm trực tiếp 20.000đ đơn từ 150k",
                BranchId = null,
                VoucherType = VoucherType.General,
                DiscountType = DiscountType.FixedAmount,
                DiscountValue = 20000,
                MinOrderAmount = 150000,
                StartDate = now.AddDays(-5),
                EndDate = now.AddDays(45),
                UsageLimit = 300,
                IsActive = true
            }
        };
        context.Vouchers.AddRange(vouchers);

        // 7. Customer Loyalty (including 1 registered user and 1 offline POS walk-in phone for O2O sync demo)
        var loyalties = new List<CustomerLoyalty>
        {
            new()
            {
                PhoneNumber = customerUser.PhoneNumber,
                UserId = customerUser.Id,
                CustomerName = customerUser.FullName,
                PointsBalance = 250,
                TotalSpent = 2500000,
                Tier = "Silver"
            },
            new()
            {
                PhoneNumber = "0912345678",
                UserId = null, // Walk-in customer who bought at POS; will auto-sync when registering on Mobile App!
                CustomerName = "Khách mua tại quầy (0912345678)",
                PointsBalance = 120,
                TotalSpent = 1200000,
                Tier = "Bronze"
            }
        };
        context.CustomerLoyalties.AddRange(loyalties);
        await context.SaveChangesAsync();

        // 8. Sample historical orders (for Dashboard Revenue Charts & Apriori Market Basket Analysis)
        var sampleBaskets = new List<(int branchId, OrderChannel channel, int daysAgo, int[] productIndices)>
        {
            (cn1.Id, OrderChannel.POS, 12, new[] { 0, 1, 2, 12 }),    // Ức gà + Bông cải + Cà chua bi + Dầu oliu (Eat Clean combo)
            (cn1.Id, OrderChannel.Online, 10, new[] { 0, 1, 9, 12 }), // Ức gà + Bông cải + Gạo lứt + Dầu oliu
            (cn1.Id, OrderChannel.POS, 9, new[] { 0, 1, 15 }),        // Ức gà + Bông cải + Xà lách
            (cn1.Id, OrderChannel.Online, 8, new[] { 5, 6, 7, 13 }),  // Trứng + Sữa tươi + Sữa chua + Bánh mì (Bữa sáng combo)
            (cn1.Id, OrderChannel.POS, 7, new[] { 5, 6, 13, 14 }),    // Trứng + Sữa tươi + Bánh mì + Nước cam
            (cn1.Id, OrderChannel.Online, 6, new[] { 3, 8, 11 }),     // Ba rọi + Gạo ST25 + Nước mắm (Gia đình combo)
            (cn1.Id, OrderChannel.POS, 5, new[] { 3, 8, 11, 5 }),     // Ba rọi + Gạo ST25 + Nước mắm + Trứng
            (cn1.Id, OrderChannel.Online, 4, new[] { 4, 1, 2, 12 }),  // Cá hồi + Bông cải + Cà chua bi + Dầu oliu
            (cn2.Id, OrderChannel.POS, 4, new[] { 5, 6, 7, 13 }),     // Trứng + Sữa + Sữa chua + Bánh mì
            (cn2.Id, OrderChannel.Online, 3, new[] { 0, 1, 2, 15 }),  // Ức gà + Bông cải + Cà chua + Xà lách
            (cn2.Id, OrderChannel.POS, 2, new[] { 10, 5, 14 }),       // Mì Hảo Hảo + Trứng + Nước cam
            (cn1.Id, OrderChannel.Online, 1, new[] { 0, 1, 6, 13 })   // Ức gà + Bông cải + Sữa + Bánh mì
        };

        int orderSeq = 1;
        foreach (var basket in sampleBaskets)
        {
            var created = now.AddDays(-basket.daysAgo);
            var order = new Order
            {
                OrderCode = $"ORD-{created:yyyyMMdd}-{orderSeq:D4}",
                BranchId = basket.branchId,
                CustomerUserId = basket.channel == OrderChannel.Online ? customerUser.Id : null,
                CustomerPhone = basket.channel == OrderChannel.Online ? customerUser.PhoneNumber : "0912345678",
                StaffUserId = basket.channel == OrderChannel.POS ? staffUser.Id : null,
                Channel = basket.channel,
                FulfillmentType = basket.channel == OrderChannel.POS ? OrderFulfillmentType.InStore : OrderFulfillmentType.Delivery,
                Status = OrderStatus.Completed,
                PaymentMethod = basket.channel == OrderChannel.POS ? PaymentMethod.Cash : PaymentMethod.EWallet,
                ShippingAddress = basket.channel == OrderChannel.Online ? "45 Bạch Đằng, Quận Hải Châu, TP. Đà Nẵng" : null,
                CreatedAt = created,
                UpdatedAt = created
            };

            decimal subTotal = 0;
            foreach (var pIdx in basket.productIndices)
            {
                var prod = products[pIdx];
                var batch = batches.First(b => b.BranchId == basket.branchId && b.ProductId == prod.Id);
                int qty = (orderSeq % 2) + 1;
                decimal lineTotal = prod.BasePrice * qty;
                subTotal += lineTotal;

                order.Items.Add(new OrderItem
                {
                    ProductId = prod.Id,
                    BatchId = batch.Id,
                    ProductName = prod.Name,
                    BatchCode = batch.BatchCode,
                    UnitPrice = prod.BasePrice,
                    CostPrice = batch.ImportPrice,
                    Quantity = qty,
                    LineTotal = lineTotal
                });
            }

            order.SubTotal = subTotal;
            order.TotalAmount = subTotal;
            order.PointsEarned = (int)(subTotal / 10000);
            context.Orders.Add(order);
            orderSeq++;
        }

        // Add 1 pending online order at CN01 so Staff can practice fulfillment immediately
        var pendingOrder = new Order
        {
            OrderCode = $"ORD-{now:yyyyMMdd}-9001",
            BranchId = cn1.Id,
            CustomerUserId = customerUser.Id,
            CustomerPhone = customerUser.PhoneNumber,
            Channel = OrderChannel.Online,
            FulfillmentType = OrderFulfillmentType.ClickAndCollect,
            Status = OrderStatus.Pending,
            PaymentMethod = PaymentMethod.BankTransfer,
            SubTotal = products[0].BasePrice * 2 + products[1].BasePrice,
            TotalAmount = products[0].BasePrice * 2 + products[1].BasePrice,
            PointsEarned = 12,
            Note = "Khách hẹn ghé quầy nhận lúc 17h30",
            CreatedAt = now.AddMinutes(-25),
            UpdatedAt = now.AddMinutes(-25),
            Items = new List<OrderItem>
            {
                new()
                {
                    ProductId = products[0].Id,
                    ProductName = products[0].Name,
                    UnitPrice = products[0].BasePrice,
                    CostPrice = Math.Round(products[0].BasePrice * 0.72m, 0),
                    Quantity = 2,
                    LineTotal = products[0].BasePrice * 2
                },
                new()
                {
                    ProductId = products[1].Id,
                    ProductName = products[1].Name,
                    UnitPrice = products[1].BasePrice,
                    CostPrice = Math.Round(products[1].BasePrice * 0.72m, 0),
                    Quantity = 1,
                    LineTotal = products[1].BasePrice
                }
            }
        };
        context.Orders.Add(pendingOrder);
        await context.SaveChangesAsync();
    }

    private static async Task EnsureSchemaUpToDateAsync(AppDbContext context)
    {
        await context.Database.ExecuteSqlRawAsync(@"
            IF COL_LENGTH('Users', 'Username') IS NULL
            BEGIN
                ALTER TABLE [Users] ADD [Username] nvarchar(60) NULL;
            END
        ");

        await context.Database.ExecuteSqlRawAsync(@"
            IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Users_Username' AND object_id = OBJECT_ID('Users'))
            BEGIN
                CREATE UNIQUE NONCLUSTERED INDEX [IX_Users_Username] ON [Users] ([Username]) WHERE [Username] IS NOT NULL;
            END
        ");

        await context.Database.ExecuteSqlRawAsync(@"
            IF OBJECT_ID('GoodsReceiptRequests', 'U') IS NULL
            BEGIN
                CREATE TABLE [GoodsReceiptRequests] (
                    [Id] int IDENTITY(1,1) NOT NULL PRIMARY KEY,
                    [ReceiptCode] nvarchar(50) NOT NULL,
                    [BranchId] int NOT NULL,
                    [ProductId] int NOT NULL,
                    [BatchCode] nvarchar(50) NOT NULL,
                    [ManufactureDate] datetime2 NOT NULL,
                    [ExpiryDate] datetime2 NOT NULL,
                    [ImportPrice] decimal(18,2) NOT NULL,
                    [Quantity] int NOT NULL,
                    [SupplierName] nvarchar(150) NULL,
                    [DocumentNumber] nvarchar(80) NULL,
                    [Note] nvarchar(400) NULL,
                    [Status] int NOT NULL,
                    [CreatedByUserId] int NOT NULL,
                    [ApprovedByUserId] int NULL,
                    [ReviewNote] nvarchar(400) NULL,
                    [CreatedBatchId] int NULL,
                    [CreatedAt] datetime2 NOT NULL,
                    [ReviewedAt] datetime2 NULL,
                    CONSTRAINT [FK_GoodsReceiptRequests_Branches_BranchId] FOREIGN KEY ([BranchId]) REFERENCES [Branches]([Id]),
                    CONSTRAINT [FK_GoodsReceiptRequests_Products_ProductId] FOREIGN KEY ([ProductId]) REFERENCES [Products]([Id]),
                    CONSTRAINT [FK_GoodsReceiptRequests_Users_CreatedByUserId] FOREIGN KEY ([CreatedByUserId]) REFERENCES [Users]([Id]),
                    CONSTRAINT [FK_GoodsReceiptRequests_Users_ApprovedByUserId] FOREIGN KEY ([ApprovedByUserId]) REFERENCES [Users]([Id]),
                    CONSTRAINT [FK_GoodsReceiptRequests_InventoryBatches_CreatedBatchId] FOREIGN KEY ([CreatedBatchId]) REFERENCES [InventoryBatches]([Id])
                );
                CREATE UNIQUE NONCLUSTERED INDEX [IX_GoodsReceiptRequests_ReceiptCode] ON [GoodsReceiptRequests] ([ReceiptCode]);
            END
        ");
    }

    private record StoreAccountSeed(
        string FullName,
        string Username,
        string PasswordPlain,
        string Email,
        string PhoneNumber,
        UserRole Role,
        string BranchCode
    );

    private static async Task SyncDefaultStoreAccountsAsync(AppDbContext context)
    {
        var branches = await context.Branches.ToDictionaryAsync(b => b.Code, b => b.Id);

        var accounts = new List<StoreAccountSeed>
        {
            // CN01 - Vincom Plaza Đà Nẵng (2 Quản lý + 3 Nhân viên)
            new("Đoàn Xuân Nam", "nam.ql", "nam1@", "manager.sontra@winmart-dn.vn", "0905101001", UserRole.StoreManager, "CN01"),
            new("Trần Quang Huy", "huy.ql", "huy1@", "manager2.sontra@winmart-dn.vn", "0905101002", UserRole.StoreManager, "CN01"),
            new("Phạm Thị Lan", "lan.nv", "lan1@", "staff.sontra@winmart-dn.vn", "0905101003", UserRole.Staff, "CN01"),
            new("Lê Nhật Minh", "minh.nv", "minh1@", "staff2.sontra@winmart-dn.vn", "0905101004", UserRole.Staff, "CN01"),
            new("Nguyễn Thu Trang", "trang.nv", "trang1@", "staff3.sontra@winmart-dn.vn", "0905101005", UserRole.Staff, "CN01"),

            // CN02 - Hải Châu Đà Nẵng (2 Quản lý + 3 Nhân viên)
            new("Lê Quốc Hưng", "hung.ql", "hung1@", "manager.haichau@winmart-dn.vn", "0905102001", UserRole.StoreManager, "CN02"),
            new("Võ Phương Thảo", "thao.ql", "thao1@", "manager2.haichau@winmart-dn.vn", "0905102002", UserRole.StoreManager, "CN02"),
            new("Đinh Anh Tuấn", "tuan.nv", "tuan1@", "staff.haichau@winmart-dn.vn", "0905102003", UserRole.Staff, "CN02"),
            new("Huỳnh Tường Vy", "vy.nv", "vy1@", "staff2.haichau@winmart-dn.vn", "0905102004", UserRole.Staff, "CN02"),
            new("Bùi Tiến Đạt", "dat.nv", "dat1@", "staff3.haichau@winmart-dn.vn", "0905102005", UserRole.Staff, "CN02"),

            // CN03 - Nguyễn Văn Linh Đà Nẵng (2 Quản lý + 3 Nhân viên)
            new("Đặng Hoàng Long", "long.ql", "long1@", "manager.nvl@winmart-dn.vn", "0905103001", UserRole.StoreManager, "CN03"),
            new("Phan Bảo Ngọc", "ngoc.ql", "ngoc1@", "manager2.nvl@winmart-dn.vn", "0905103002", UserRole.StoreManager, "CN03"),
            new("Ngô Gia Phúc", "phuc.nv", "phuc1@", "staff.nvl@winmart-dn.vn", "0905103003", UserRole.Staff, "CN03"),
            new("Trương Khánh Linh", "linh.nv", "linh1@", "staff2.nvl@winmart-dn.vn", "0905103004", UserRole.Staff, "CN03"),
            new("Lý Đăng Khoa", "khoa.nv", "khoa1@", "staff3.nvl@winmart-dn.vn", "0905103005", UserRole.Staff, "CN03"),
        };

        bool changed = false;

        foreach (var acc in accounts)
        {
            if (!branches.TryGetValue(acc.BranchCode, out var bid)) continue;

            var user = await context.Users.FirstOrDefaultAsync(
                u => u.Email == acc.Email || u.Username == acc.Username || u.PhoneNumber == acc.PhoneNumber
            );

            if (user == null)
            {
                context.Users.Add(new User
                {
                    FullName = acc.FullName,
                    Username = acc.Username,
                    Email = acc.Email,
                    PhoneNumber = acc.PhoneNumber,
                    PasswordHash = BCrypt.Net.BCrypt.HashPassword(acc.PasswordPlain),
                    Role = acc.Role,
                    BranchId = bid,
                    IsActive = true
                });
                changed = true;
                continue;
            }

            if (user.Username != acc.Username) { user.Username = acc.Username; changed = true; }
            if (user.FullName != acc.FullName) { user.FullName = acc.FullName; changed = true; }
            if (user.PhoneNumber != acc.PhoneNumber) { user.PhoneNumber = acc.PhoneNumber; changed = true; }
            if (user.Role != acc.Role) { user.Role = acc.Role; changed = true; }
            if (user.BranchId != bid) { user.BranchId = bid; changed = true; }
            if (!BCrypt.Net.BCrypt.Verify(acc.PasswordPlain, user.PasswordHash))
            {
                user.PasswordHash = BCrypt.Net.BCrypt.HashPassword(acc.PasswordPlain);
                changed = true;
            }
        }

        if (changed)
            await context.SaveChangesAsync();

        // Seed 1 sample PendingApproval goods receipt request at CN01 (created by nam.ql -> awaits huy.ql)
        if (!await context.GoodsReceiptRequests.AnyAsync()
            && branches.TryGetValue("CN01", out var cn1Id))
        {
            var nam = await context.Users.FirstOrDefaultAsync(u => u.Username == "nam.ql");
            var prod = await context.Products.OrderBy(p => p.Id).FirstOrDefaultAsync();
            if (nam != null && prod != null)
            {
                var now = DateTime.UtcNow;
                context.GoodsReceiptRequests.Add(new GoodsReceiptRequest
                {
                    ReceiptCode = $"PNK-{now:yyyyMMdd}-001",
                    BranchId = cn1Id,
                    ProductId = prod.Id,
                    BatchCode = $"LOT-PNK-{now:ddMM}01",
                    ManufactureDate = now.Date.AddDays(-1),
                    ExpiryDate = now.Date.AddDays(12),
                    ImportPrice = Math.Round(prod.BasePrice * 0.72m, 0),
                    Quantity = 25,
                    SupplierName = "Công ty Nông sản Sạch Đà Lạt",
                    DocumentNumber = $"HD-NCC-{now:yyyyMM}-88",
                    Note = "Phiếu mẫu cần quản lý thứ 2 (huy.ql) kiểm tra và ký duyệt nhập kho",
                    Status = GoodsReceiptStatus.PendingApproval,
                    CreatedByUserId = nam.Id,
                    CreatedAt = now
                });
                await context.SaveChangesAsync();
            }
        }
    }
}
