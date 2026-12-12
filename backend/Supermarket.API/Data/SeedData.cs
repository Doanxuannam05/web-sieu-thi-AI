using Microsoft.EntityFrameworkCore;
using Supermarket.API.Entities;

namespace Supermarket.API.Data;

public static class SeedData
{
    public static async Task InitializeAsync(AppDbContext context)
    {
        await context.Database.EnsureCreatedAsync();
        await EnsureSchemaUpToDateAsync(context);
        await EnsureDefaultNotificationAsync(context);

        if (await context.Branches.AnyAsync())
        {
            await SyncDefaultStoreAccountsAsync(context);
            await SyncExpandedCatalogAndImagesAsync(context);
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

        await SyncExpandedCatalogAndImagesAsync(context);
    }

    private static async Task EnsureSchemaUpToDateAsync(AppDbContext context)
    {
        if (context.Database.IsNpgsql())
        {
            await context.Database.ExecuteSqlRawAsync(@"
                CREATE TABLE IF NOT EXISTS ""PasswordResetTokens"" (
                    ""Id"" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                    ""UserId"" integer NOT NULL,
                    ""CodeHash"" character varying(128) NOT NULL,
                    ""ExpiresAt"" timestamp without time zone NOT NULL,
                    ""IsUsed"" boolean NOT NULL DEFAULT FALSE,
                    ""FailedAttempts"" integer NOT NULL DEFAULT 0,
                    ""CreatedAt"" timestamp without time zone NOT NULL,
                    ""UsedAt"" timestamp without time zone NULL,
                    CONSTRAINT ""FK_PasswordResetTokens_Users_UserId""
                        FOREIGN KEY (""UserId"") REFERENCES ""Users"" (""Id"") ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS ""IX_PasswordResetTokens_UserId"" ON ""PasswordResetTokens"" (""UserId"");

                CREATE TABLE IF NOT EXISTS ""UserNotifications"" (
                    ""Id"" integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                    ""Title"" character varying(180) NOT NULL,
                    ""Body"" character varying(600) NOT NULL,
                    ""Type"" character varying(30) NOT NULL,
                    ""TargetAudience"" character varying(30) NOT NULL,
                    ""TargetPhone"" character varying(20) NULL,
                    ""TargetBranchId"" integer NULL,
                    ""ActionUrl"" character varying(250) NULL,
                    ""IsRead"" boolean NOT NULL DEFAULT FALSE,
                    ""CreatedAt"" timestamp without time zone NOT NULL
                );
                CREATE INDEX IF NOT EXISTS ""IX_UserNotifications_TargetPhone_CreatedAt"" ON ""UserNotifications"" (""TargetPhone"", ""CreatedAt"");
                CREATE INDEX IF NOT EXISTS ""IX_UserNotifications_TargetBranchId_CreatedAt"" ON ""UserNotifications"" (""TargetBranchId"", ""CreatedAt"");
                CREATE INDEX IF NOT EXISTS ""IX_UserNotifications_TargetAudience_CreatedAt"" ON ""UserNotifications"" (""TargetAudience"", ""CreatedAt"");
            ");
            return;
        }

        if (!context.Database.IsSqlServer()) return;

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

        await context.Database.ExecuteSqlRawAsync(@"
            IF OBJECT_ID('PasswordResetTokens', 'U') IS NULL
            BEGIN
                CREATE TABLE [PasswordResetTokens] (
                    [Id] int IDENTITY(1,1) NOT NULL PRIMARY KEY,
                    [UserId] int NOT NULL,
                    [CodeHash] nvarchar(128) NOT NULL,
                    [ExpiresAt] datetime2 NOT NULL,
                    [IsUsed] bit NOT NULL DEFAULT 0,
                    [FailedAttempts] int NOT NULL DEFAULT 0,
                    [CreatedAt] datetime2 NOT NULL,
                    [UsedAt] datetime2 NULL,
                    CONSTRAINT [FK_PasswordResetTokens_Users_UserId] FOREIGN KEY ([UserId]) REFERENCES [Users]([Id]) ON DELETE CASCADE
                );
                CREATE INDEX [IX_PasswordResetTokens_UserId] ON [PasswordResetTokens] ([UserId]);
            END
        ");

        await context.Database.ExecuteSqlRawAsync(@"
            IF OBJECT_ID('UserNotifications', 'U') IS NULL
            BEGIN
                CREATE TABLE [UserNotifications] (
                    [Id] int IDENTITY(1,1) NOT NULL PRIMARY KEY,
                    [Title] nvarchar(180) NOT NULL,
                    [Body] nvarchar(600) NOT NULL,
                    [Type] nvarchar(30) NOT NULL,
                    [TargetAudience] nvarchar(30) NOT NULL,
                    [TargetPhone] nvarchar(20) NULL,
                    [TargetBranchId] int NULL,
                    [ActionUrl] nvarchar(250) NULL,
                    [IsRead] bit NOT NULL DEFAULT 0,
                    [CreatedAt] datetime2 NOT NULL
                );
                CREATE INDEX [IX_UserNotifications_TargetPhone_CreatedAt] ON [UserNotifications] ([TargetPhone], [CreatedAt]);
                CREATE INDEX [IX_UserNotifications_TargetBranchId_CreatedAt] ON [UserNotifications] ([TargetBranchId], [CreatedAt]);
                CREATE INDEX [IX_UserNotifications_TargetAudience_CreatedAt] ON [UserNotifications] ([TargetAudience], [CreatedAt]);
            END
        ");
    }

    private static async Task EnsureDefaultNotificationAsync(AppDbContext context)
    {
        if (await context.UserNotifications.AnyAsync()) return;

        context.UserNotifications.Add(new UserNotification
        {
            Title = "Chào mừng đến WinMart Đà Nẵng O2O",
            Body = "Bật thông báo đẩy để nhận cập nhật đơn hàng, điểm thưởng POS và ưu đãi cận date theo thời gian thực.",
            Type = "Promotion",
            TargetAudience = "All",
            ActionUrl = "/customer",
            IsRead = false,
            CreatedAt = DateTime.UtcNow
        });
        await context.SaveChangesAsync();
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

        var adminUser = await context.Users.FirstOrDefaultAsync(
            u => u.PhoneNumber == "0900000001" || u.Email == "admin@winmart-dn.vn"
        );
        if (adminUser != null && string.IsNullOrWhiteSpace(adminUser.Username))
        {
            adminUser.Username = "admin.ql";
            changed = true;
        }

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

    private record CatalogCategorySeed(string Slug, string Name, string Description, string Icon);

    private record CatalogProductSeed(
        string Barcode,
        string Name,
        string CategorySlug,
        string Unit,
        decimal BasePrice,
        string ImageUrl,
        string NutritionTags,
        string Description
    );

    private static async Task SyncExpandedCatalogAndImagesAsync(AppDbContext context)
    {
        var categorySeeds = new List<CatalogCategorySeed>
        {
            new("rau-cu-qua", "Rau củ quả", "Rau xanh, củ quả tươi sạch mỗi ngày", "🥬"),
            new("thit-hai-san", "Thịt & Hải sản", "Thịt heo, bò, gà và hải sản tươi sống", "🥩"),
            new("trai-cay-tuoi", "Trái cây tươi", "Trái cây nội địa và nhập khẩu tươi ngon", "🍎"),
            new("sua-trung", "Sữa & Trứng", "Sữa tươi, sữa chua, phô mai, trứng gà sạch", "🥛"),
            new("do-kho-gia-vi", "Đồ khô & Gia vị", "Gạo, mì, bún, dầu ăn, gia vị nêm", "🍜"),
            new("do-uong", "Đồ uống", "Nước ép, trà, cà phê, nước giải khát", "🧃"),
            new("banh-keo", "Bánh kẹo & Ăn vặt", "Bánh mì, snack, hạt dinh dưỡng, sô-cô-la", "🍞"),
            new("thuc-pham-dong-lanh", "Thực phẩm đông lạnh", "Há cảo, xúc xích, chả giò, kem tươi đông lạnh", "❄️"),
            new("hoa-my-pham-gia-dung", "Hóa mỹ phẩm & Gia dụng", "Nước giặt, nước rửa chén, giấy vệ sinh", "🧴"),
            new("cham-soc-ca-nhan", "Chăm sóc cá nhân & Mẹ Bé", "Dầu gội, kem đánh răng, khăn ướt em bé", "🧼")
        };

        var existingCategories = await context.Categories.ToDictionaryAsync(c => c.Slug, StringComparer.OrdinalIgnoreCase);
        bool catChanged = false;
        foreach (var seed in categorySeeds)
        {
            if (!existingCategories.ContainsKey(seed.Slug))
            {
                var cat = new Category
                {
                    Slug = seed.Slug,
                    Name = seed.Name,
                    Description = seed.Description,
                    Icon = seed.Icon
                };
                context.Categories.Add(cat);
                existingCategories[seed.Slug] = cat;
                catChanged = true;
            }
        }
        if (catChanged)
        {
            await context.SaveChangesAsync();
            existingCategories = await context.Categories.ToDictionaryAsync(c => c.Slug, StringComparer.OrdinalIgnoreCase);
        }

        var productSeeds = new List<CatalogProductSeed>
        {
            // Rau củ quả (6)
            new("8934563111028", "Bông cải xanh Đà Lạt 400g", "rau-cu-qua", "Bông", 24000, "/images/products/bong-cai-xanh.jpg", "Eat Clean,Rau xanh,Gia đình có trẻ nhỏ", "Bông cải xanh tươi giòn giàu chất xơ"),
            new("8934563111035", "Cà chua bi hữu cơ 300g", "rau-cu-qua", "Hộp", 28000, "/images/products/ca-chua-bi.jpg", "Eat Clean,Salad,Nấu ăn nhanh", "Cà chua bi ngọt thanh trồng thủy canh"),
            new("8934563111165", "Rau xà lách thủy canh 300g", "rau-cu-qua", "Gói", 19000, "/images/products/rau-xa-lach.jpg", "Eat Clean,Rau xanh,Salad", "Xà lách giòn ngọt trồng thủy canh sạch"),
            new("8934563111172", "Cà rốt Đà Lạt tươi 500g", "rau-cu-qua", "Túi", 16000, "/images/products/ca-rot-da-lat.jpg", "Eat Clean,Gia đình có trẻ nhỏ,Rau củ", "Cà rốt tươi giòn ngọt trồng tại Đà Lạt"),
            new("8934563111189", "Khoai lang mật Đà Lạt 1kg", "rau-cu-qua", "Túi", 32000, "/images/products/khoai-lang-mat.jpg", "Eat Clean,Tinh bột tốt,Bữa sáng", "Khoai lang mật dẻo ngọt giàu chất xơ"),
            new("8934563111196", "Nấm kim châm Hàn Quốc 150g", "rau-cu-qua", "Gói", 18000, "/images/products/nam-kim-cham.jpg", "Eat Clean,Nấu ăn nhanh,Lẩu", "Nấm kim châm trắng giòn ngọt đóng gói sạch"),

            // Thịt & Hải sản (6)
            new("8934563111011", "Ức gà phi lê tươi 500g", "thit-hai-san", "Khay", 52000, "/images/products/uc-ga-phi-le.jpg", "Eat Clean,Protein,Nấu ăn nhanh", "Ức gà sạch đóng khay tiêu chuẩn VietGAP"),
            new("8934563111042", "Thịt ba rọi heo VietGAP 500g", "thit-hai-san", "Khay", 85000, "/images/products/thit-ba-roi.jpg", "Gia đình,Truyền thống,Protein", "Thịt ba rọi tươi cắt lát vừa ăn"),
            new("8934563111059", "Cá hồi phi lê Na Uy 300g", "thit-hai-san", "Khay", 145000, "/images/products/ca-hoi-phi-le.jpg", "Eat Clean,Gia đình có trẻ nhỏ,Omega-3", "Cá hồi tươi nhập khẩu giàu Omega-3"),
            new("8934563111202", "Thịt thăn bò Úc tươi 300g", "thit-hai-san", "Khay", 129000, "/images/products/thit-than-bo.jpg", "Protein,Gia đình,Eat Clean", "Thịt thăn bò Úc mềm ngọt cắt lát chuẩn steak"),
            new("8934563111219", "Tôm thẻ tươi sạch 400g", "thit-hai-san", "Khay", 115000, "/images/products/tom-the-tuoi.jpg", "Protein,Hải sản,Gia đình có trẻ nhỏ", "Tôm thẻ tươi ngọt thịt đóng khay mát mỗi ngày"),
            new("8934563111226", "Thịt heo xay sạch MeatDeli 400g", "thit-hai-san", "Khay", 64000, "/images/products/thit-heo-xay.jpg", "Gia đình,Nấu ăn nhanh,Protein", "Thịt heo mát xay sẵn tiện lợi nấu canh, xào"),

            // Trái cây tươi (5)
            new("8934563111233", "Táo Envy New Zealand 1kg", "trai-cay-tuoi", "Túi", 119000, "/images/products/tao-envy.jpg", "Eat Clean,Trái cây,Gia đình có trẻ nhỏ", "Táo Envy đỏ giòn ngọt đậm nhập khẩu New Zealand"),
            new("8934563111240", "Chuối tiêu hồng chín cây 1kg", "trai-cay-tuoi", "Nải", 29000, "/images/products/chuoi-tieu.jpg", "Eat Clean,Bữa sáng,Tiết kiệm", "Chuối chín tự nhiên giàu kali và năng lượng"),
            new("8934563111257", "Bơ sáp Đắk Lắk loại 1 (1kg)", "trai-cay-tuoi", "Túi", 59000, "/images/products/bo-sap-dak-lak.jpg", "Eat Clean,Salad,Gia đình có trẻ nhỏ", "Bơ sáp dẻo béo tự nhiên, thích hợp làm sinh tố và salad"),
            new("8934563111264", "Cam sành Vĩnh Long 1kg", "trai-cay-tuoi", "Túi", 35000, "/images/products/cam-sanh.jpg", "Vitamin C,Gia đình,Tiết kiệm", "Cam sành mọng nước giàu Vitamin C tăng sức đề kháng"),
            new("8934563111271", "Nho xanh không hạt Úc 500g", "trai-cay-tuoi", "Hộp", 115000, "/images/products/nho-xanh.jpg", "Trái cây,Eat Clean,Ăn vặt lành mạnh", "Nho xanh vỏ mỏng giòn tan, ngọt thanh không hạt"),

            // Sữa & Trứng (5)
            new("8934563111066", "Trứng gà ta sạch hộp 10 quả", "sua-trung", "Hộp", 36000, "/images/products/trung-ga-ta.jpg", "Eat Clean,Gia đình có trẻ nhỏ,Nấu ăn nhanh", "Trứng gà ta dinh dưỡng, vỏ sạch"),
            new("8934563111073", "Sữa tươi Vinamilk ít đường 1L", "sua-trung", "Hộp", 34000, "/images/products/sua-tuoi-1l.jpg", "Gia đình có trẻ nhỏ,Bữa sáng,Eat Clean", "Sữa tươi tiệt trùng 100% ít đường"),
            new("8934563111080", "Sữa chua không đường lốc 4 hộp", "sua-trung", "Lốc", 29000, "/images/products/sua-chua.jpg", "Eat Clean,Gia đình có trẻ nhỏ,Bữa sáng", "Sữa chua lên men tự nhiên tốt cho tiêu hóa"),
            new("8934563111288", "Phô mai Con Bò Cười hộp 8 miếng", "sua-trung", "Hộp", 42000, "/images/products/pho-mai.jpg", "Gia đình có trẻ nhỏ,Bữa sáng,Canxi", "Phô mai béo mịn giàu canxi và vitamin D"),
            new("8934563111295", "Sữa hạt óc chó hạnh nhân 1L", "sua-trung", "Hộp", 54000, "/images/products/sua-hat-hanh-nhan.jpg", "Eat Clean,Bữa sáng,Thuần chay", "Sữa thực vật từ hạt óc chó và hạnh nhân ít đường"),

            // Đồ khô & Gia vị (6)
            new("8934563111097", "Gạo ST25 thượng hạng túi 5kg", "do-kho-gia-vi", "Túi", 165000, "/images/products/gao-st25.jpg", "Gia đình,Truyền thống,Tinh bột", "Gạo thơm ST25 hạt dài dẻo mềm"),
            new("8934563111103", "Gạo lứt huyết rồng túi 1kg", "do-kho-gia-vi", "Túi", 42000, "/images/products/gao-lut.jpg", "Eat Clean,Tinh bột tốt", "Gạo lứt giàu dinh dưỡng cho người ăn kiêng"),
            new("8934563111110", "Mì ăn liền Hảo Hảo tôm chua cay (Lốc 5)", "do-kho-gia-vi", "Lốc", 22000, "/images/products/mi-an-lien.jpg", "Nấu ăn nhanh,Tiện lợi", "Mì tôm chua cay hương vị quen thuộc"),
            new("8934563111127", "Nước mắm Phú Quốc 500ml", "do-kho-gia-vi", "Chai", 48000, "/images/products/nuoc-mam.jpg", "Gia đình,Gia vị", "Nước mắm cá cơm nguyên chất 40 độ đạm"),
            new("8934563111134", "Dầu ô liu nguyên chất 250ml", "do-kho-gia-vi", "Chai", 79000, "/images/products/dau-o-liu.jpg", "Eat Clean,Gia vị,Salad", "Dầu ô liu Extra Virgin ép lạnh"),
            new("8934563111301", "Yến mạch cán dẹt Quaker 500g", "do-kho-gia-vi", "Hộp", 56000, "/images/products/yen-mach.jpg", "Eat Clean,Bữa sáng,Tinh bột tốt", "Yến mạch nguyên chất 100% giàu chất xơ hòa tan"),

            // Đồ uống (5)
            new("8934563111158", "Nước cam ép nguyên chất 1L", "do-uong", "Hộp", 45000, "/images/products/nuoc-cam-ep.jpg", "Gia đình có trẻ nhỏ,Bữa sáng,Vitamin C", "Nước cam ép 100% không thêm đường"),
            new("8934563111318", "Cà phê rang xay Trung Nguyên 500g", "do-uong", "Gói", 98000, "/images/products/ca-phe-rang-xay.jpg", "Bữa sáng,Đồ uống,Tỉnh táo", "Cà phê rang xay đậm đà hương vị truyền thống"),
            new("8934563111325", "Trà xanh không độ lốc 6 chai 455ml", "do-uong", "Lốc", 54000, "/images/products/tra-xanh.jpg", "Giải khát,Tiện lợi,Tiết kiệm", "Trà xanh chiết xuất từ lá trà tươi thanh mát"),
            new("8934563111332", "Nước khoáng thiên nhiên LaVie 1.5L (Lốc 6)", "do-uong", "Lốc", 62000, "/images/products/nuoc-khoang.jpg", "Eat Clean,Gia đình,Giải khát", "Nước khoáng thiên nhiên bổ sung khoáng chất thiết yếu"),
            new("8934563111349", "Nước dừa tươi đóng hộp 1L", "do-uong", "Hộp", 44000, "/images/products/nuoc-dua-tuoi.jpg", "Eat Clean,Giải khát,Tự nhiên", "Nước dừa tươi Bến Tre 100% không chất bảo quản"),

            // Bánh kẹo & Ăn vặt (5)
            new("8934563111141", "Bánh mì nguyên cám gối 400g", "banh-keo", "Gói", 32000, "/images/products/banh-mi-nguyen-cam.jpg", "Eat Clean,Bữa sáng,Nấu ăn nhanh", "Bánh mì sandwich nguyên cám giàu chất xơ"),
            new("8934563111356", "Hạt hạnh nhân rang bơ túi 250g", "banh-keo", "Túi", 89000, "/images/products/hat-hanh-nhan.jpg", "Eat Clean,Ăn vặt lành mạnh,Protein", "Hạnh nhân Mỹ rang giòn thơm béo, giàu vitamin E"),
            new("8934563111363", "Sô-cô-la đen nguyên chất 70% thanh 100g", "banh-keo", "Thanh", 49000, "/images/products/so-co-la-den.jpg", "Ăn vặt,Eat Clean,Năng lượng", "Sô-cô-la đen hàm lượng cacao 70% ít ngọt"),
            new("8934563111370", "Bánh quy bơ Danisa hộp 200g", "banh-keo", "Hộp", 68000, "/images/products/banh-quy-bo.jpg", "Gia đình,Ăn vặt,Quà tặng", "Bánh quy bơ giòn thơm công thức truyền thống Đan Mạch"),
            new("8934563111387", "Snack khoai tây vị tự nhiên gói 150g", "banh-keo", "Gói", 26000, "/images/products/snack-khoai-tay.jpg", "Ăn vặt,Tiện lợi,Tiết kiệm", "Khoai tây cắt lát mỏng chiên giòn vị muối nhẹ"),

            // Thực phẩm đông lạnh (4)
            new("8934563111394", "Há cảo tôm thịt Bibigo gói 300g", "thuc-pham-dong-lanh", "Gói", 58000, "/images/products/ha-cao-tom-thit.jpg", "Nấu ăn nhanh,Bữa sáng,Gia đình", "Há cảo nhân tôm thịt đậm vị, hấp hoặc chiên trong 5 phút"),
            new("8934563111400", "Xúc xích xông khói Đức gói 500g", "thuc-pham-dong-lanh", "Gói", 82000, "/images/products/xuc-xich-xong-khoi.jpg", "Nấu ăn nhanh,Bữa sáng,Gia đình có trẻ nhỏ", "Xúc xích thịt heo xông khói gỗ sồi giòn dai"),
            new("8934563111417", "Chả giò hải sản giòn rụm hộp 400g", "thuc-pham-dong-lanh", "Hộp", 65000, "/images/products/cha-gio-hai-san.jpg", "Gia đình,Nấu ăn nhanh,Tiện lợi", "Chả giò cuốn sẵn nhân tôm cua tiện chiên giòn"),
            new("8934563111424", "Kem tươi vị Vani hộp 450ml", "thuc-pham-dong-lanh", "Hộp", 69000, "/images/products/kem-vani.jpg", "Ăn vặt,Gia đình có trẻ nhỏ,Giải nhiệt", "Kem sữa tươi vị vani tự nhiên mềm mịn"),

            // Hóa mỹ phẩm & Gia dụng (3)
            new("8934563111431", "Nước giặt OMO Matic cửa trước túi 3.6kg", "hoa-my-pham-gia-dung", "Túi", 189000, "/images/products/nuoc-giat.jpg", "Gia dụng,Gia đình,Tiết kiệm", "Nước giặt đậm đặc sạch vết bẩn cứng đầu, bền màu vải"),
            new("8934563111448", "Nước rửa chén Sunlight Chanh 750g", "hoa-my-pham-gia-dung", "Chai", 35000, "/images/products/nuoc-rua-chen.jpg", "Gia dụng,Nhà bếp,Tiết kiệm", "Nước rửa chén tinh chất chanh tươi đánh bay dầu mỡ"),
            new("8934563111455", "Giấy vệ sinh Pulppy lốc 10 cuộn", "hoa-my-pham-gia-dung", "Lốc", 74000, "/images/products/giay-ve-sinh.jpg", "Gia dụng,Gia đình,Thiết yếu", "Giấy vệ sinh 2 lớp mềm mịn 100% bột giấy nguyên sinh"),

            // Chăm sóc cá nhân & Mẹ Bé (3)
            new("8934563111462", "Dầu gội thảo dược suôn mượt 650ml", "cham-soc-ca-nhan", "Chai", 135000, "/images/products/dau-goi.jpg", "Chăm sóc cá nhân,Gia đình", "Dầu gội chiết xuất thảo mộc dưỡng tóc chắc khỏe"),
            new("8934563111479", "Kem đánh răng Colgate Optic White 100g", "cham-soc-ca-nhan", "Tuýp", 46000, "/images/products/kem-danh-rang.jpg", "Chăm sóc cá nhân,Thiết yếu", "Kem đánh răng giúp răng trắng sáng và hơi thở thơm mát"),
            new("8934563111486", "Khăn ướt em bé không mùi gói 80 tờ", "cham-soc-ca-nhan", "Gói", 39000, "/images/products/khan-uot-em-be.jpg", "Gia đình có trẻ nhỏ,Mẹ & Bé,Tiện lợi", "Khăn ướt tinh khiết không cồn, an toàn cho da nhạy cảm")
        };

        var existingProducts = await context.Products.ToDictionaryAsync(p => p.Barcode);
        bool prodChanged = false;

        foreach (var seed in productSeeds)
        {
            if (!existingCategories.TryGetValue(seed.CategorySlug, out var cat)) continue;

            if (existingProducts.TryGetValue(seed.Barcode, out var existing))
            {
                if (string.IsNullOrWhiteSpace(existing.ImageUrl))
                {
                    existing.ImageUrl = seed.ImageUrl;
                    prodChanged = true;
                }
            }
            else
            {
                var prod = new Product
                {
                    Barcode = seed.Barcode,
                    Name = seed.Name,
                    CategoryId = cat.Id,
                    Unit = seed.Unit,
                    BasePrice = seed.BasePrice,
                    ImageUrl = seed.ImageUrl,
                    NutritionTags = seed.NutritionTags,
                    Description = seed.Description,
                    IsActive = true
                };
                context.Products.Add(prod);
                existingProducts[seed.Barcode] = prod;
                prodChanged = true;
            }
        }

        if (prodChanged)
        {
            await context.SaveChangesAsync();
            existingProducts = await context.Products.ToDictionaryAsync(p => p.Barcode);
        }

        var branches = await context.Branches.ToListAsync();
        var existingBranchProducts = (await context.BranchProducts
            .Select(bp => new { bp.BranchId, bp.ProductId })
            .ToListAsync())
            .Select(x => (x.BranchId, x.ProductId))
            .ToHashSet();

        var existingBatchesInfo = await context.InventoryBatches
            .Select(b => new { b.BranchId, b.ProductId, b.BatchCode })
            .ToListAsync();

        var productsWithBatches = existingBatchesInfo
            .Select(b => (b.BranchId, b.ProductId))
            .ToHashSet();

        var existingBatchCodes = existingBatchesInfo
            .Select(b => (b.BranchId, b.ProductId, b.BatchCode))
            .ToHashSet();

        var now = DateTime.UtcNow;
        var freshSlugs = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            "rau-cu-qua", "thit-hai-san", "trai-cay-tuoi", "sua-trung", "banh-keo"
        };

        bool branchDataChanged = false;
        foreach (var branch in branches)
        {
            for (int idx = 0; idx < productSeeds.Count; idx++)
            {
                var seed = productSeeds[idx];
                if (!existingProducts.TryGetValue(seed.Barcode, out var prod)) continue;

                if (!existingBranchProducts.Contains((branch.Id, prod.Id)))
                {
                    context.BranchProducts.Add(new BranchProduct
                    {
                        BranchId = branch.Id,
                        ProductId = prod.Id,
                        BranchPrice = null,
                        IsAvailable = true
                    });
                    existingBranchProducts.Add((branch.Id, prod.Id));
                    branchDataChanged = true;
                }

                if (!productsWithBatches.Contains((branch.Id, prod.Id)))
                {
                    var isFresh = freshSlugs.Contains(seed.CategorySlug);
                    var isFrozen = string.Equals(seed.CategorySlug, "thuc-pham-dong-lanh", StringComparison.OrdinalIgnoreCase);

                    var expiryA = isFresh
                        ? now.AddDays(4 + (idx % 5))
                        : isFrozen
                            ? now.AddDays(45)
                            : now.AddDays(60);
                    var expiryB = isFresh
                        ? now.AddDays(14 + (idx % 7))
                        : isFrozen
                            ? now.AddDays(120)
                            : now.AddDays(180);

                    var qtyA = isFresh ? 10 + (idx % 8) : isFrozen ? 16 : 18;
                    var qtyB = isFresh ? 28 + (idx % 12) : isFrozen ? 30 : 35;

                    var codeA = $"LOT-{branch.Code}-{prod.Id:D3}-A";
                    if (existingBatchCodes.Contains((branch.Id, prod.Id, codeA)))
                        codeA = $"LOT-{branch.Code}-{prod.Id:D3}-SA";

                    var codeB = $"LOT-{branch.Code}-{prod.Id:D3}-B";
                    if (existingBatchCodes.Contains((branch.Id, prod.Id, codeB)))
                        codeB = $"LOT-{branch.Code}-{prod.Id:D3}-SB";

                    context.InventoryBatches.Add(new InventoryBatch
                    {
                        BranchId = branch.Id,
                        ProductId = prod.Id,
                        BatchCode = codeA,
                        ManufactureDate = now.AddDays(-3),
                        ExpiryDate = expiryA,
                        ImportPrice = Math.Round(prod.BasePrice * 0.72m, 0),
                        QuantityImported = qtyA + 5,
                        QuantityRemaining = qtyA
                    });

                    context.InventoryBatches.Add(new InventoryBatch
                    {
                        BranchId = branch.Id,
                        ProductId = prod.Id,
                        BatchCode = codeB,
                        ManufactureDate = now.AddDays(-1),
                        ExpiryDate = expiryB,
                        ImportPrice = Math.Round(prod.BasePrice * 0.74m, 0),
                        QuantityImported = qtyB + 5,
                        QuantityRemaining = qtyB
                    });

                    productsWithBatches.Add((branch.Id, prod.Id));
                    existingBatchCodes.Add((branch.Id, prod.Id, codeA));
                    existingBatchCodes.Add((branch.Id, prod.Id, codeB));
                    branchDataChanged = true;
                }
            }
        }

        if (branchDataChanged)
            await context.SaveChangesAsync();
    }
}
