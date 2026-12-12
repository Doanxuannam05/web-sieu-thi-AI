using Microsoft.EntityFrameworkCore;
using Supermarket.API.Entities;

namespace Supermarket.API.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<Branch> Branches => Set<Branch>();
    public DbSet<User> Users => Set<User>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();
    public DbSet<PasswordResetToken> PasswordResetTokens => Set<PasswordResetToken>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<BranchProduct> BranchProducts => Set<BranchProduct>();
    public DbSet<InventoryBatch> InventoryBatches => Set<InventoryBatch>();
    public DbSet<InventoryTransaction> InventoryTransactions => Set<InventoryTransaction>();
    public DbSet<StockAudit> StockAudits => Set<StockAudit>();
    public DbSet<StockAuditItem> StockAuditItems => Set<StockAuditItem>();
    public DbSet<GoodsReceiptRequest> GoodsReceiptRequests => Set<GoodsReceiptRequest>();
    public DbSet<Order> Orders => Set<Order>();
    public DbSet<OrderItem> OrderItems => Set<OrderItem>();
    public DbSet<Voucher> Vouchers => Set<Voucher>();
    public DbSet<CustomerLoyalty> CustomerLoyalties => Set<CustomerLoyalty>();
    public DbSet<PointTransaction> PointTransactions => Set<PointTransaction>();
    public DbSet<UserNotification> UserNotifications => Set<UserNotification>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Unique constraints
        modelBuilder.Entity<Branch>()
            .HasIndex(b => b.Code)
            .IsUnique();

        modelBuilder.Entity<User>()
            .HasIndex(u => u.PhoneNumber)
            .IsUnique();

        var usernameIndex = modelBuilder.Entity<User>()
            .HasIndex(u => u.Username)
            .IsUnique();
        if (Database.IsNpgsql())
            usernameIndex.HasFilter("\"Username\" IS NOT NULL");
        else
            usernameIndex.HasFilter("[Username] IS NOT NULL");

        modelBuilder.Entity<User>()
            .HasOne(u => u.Branch)
            .WithMany(b => b.Users)
            .HasForeignKey(u => u.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<RefreshToken>()
            .HasIndex(rt => rt.Token)
            .IsUnique();

        modelBuilder.Entity<PasswordResetToken>()
            .HasIndex(prt => prt.UserId);

        modelBuilder.Entity<PasswordResetToken>()
            .HasOne(prt => prt.User)
            .WithMany(u => u.PasswordResetTokens)
            .HasForeignKey(prt => prt.UserId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<Category>()
            .HasIndex(c => c.Slug)
            .IsUnique();

        modelBuilder.Entity<Product>()
            .HasIndex(p => p.Barcode)
            .IsUnique();

        modelBuilder.Entity<Product>()
            .HasOne(p => p.Category)
            .WithMany(c => c.Products)
            .HasForeignKey(p => p.CategoryId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<BranchProduct>()
            .HasIndex(bp => new { bp.BranchId, bp.ProductId })
            .IsUnique();

        modelBuilder.Entity<BranchProduct>()
            .HasOne(bp => bp.Branch)
            .WithMany(b => b.BranchProducts)
            .HasForeignKey(bp => bp.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<BranchProduct>()
            .HasOne(bp => bp.Product)
            .WithMany(p => p.BranchProducts)
            .HasForeignKey(bp => bp.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<InventoryBatch>()
            .HasIndex(ib => new { ib.BranchId, ib.ProductId, ib.BatchCode })
            .IsUnique();

        if (Database.IsNpgsql())
        {
            modelBuilder.Entity<InventoryBatch>().Ignore(ib => ib.RowVersion);
            modelBuilder.Entity<InventoryBatch>()
                .Property<uint>("xmin")
                .HasColumnType("xid")
                .ValueGeneratedOnAddOrUpdate()
                .IsConcurrencyToken();
        }
        else
        {
            modelBuilder.Entity<InventoryBatch>()
                .Property(ib => ib.RowVersion)
                .IsRowVersion();
        }

        modelBuilder.Entity<InventoryBatch>()
            .HasOne(ib => ib.Branch)
            .WithMany(b => b.InventoryBatches)
            .HasForeignKey(ib => ib.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<InventoryBatch>()
            .HasOne(ib => ib.Product)
            .WithMany(p => p.InventoryBatches)
            .HasForeignKey(ib => ib.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<InventoryTransaction>()
            .HasOne(it => it.Branch)
            .WithMany()
            .HasForeignKey(it => it.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<InventoryTransaction>()
            .HasOne(it => it.Product)
            .WithMany()
            .HasForeignKey(it => it.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<InventoryTransaction>()
            .HasOne(it => it.Batch)
            .WithMany()
            .HasForeignKey(it => it.BatchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<InventoryTransaction>()
            .HasOne(it => it.PerformedByUser)
            .WithMany()
            .HasForeignKey(it => it.PerformedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StockAudit>()
            .HasIndex(sa => sa.AuditCode)
            .IsUnique();

        modelBuilder.Entity<StockAudit>()
            .HasOne(sa => sa.Branch)
            .WithMany()
            .HasForeignKey(sa => sa.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StockAudit>()
            .HasOne(sa => sa.CreatedByUser)
            .WithMany()
            .HasForeignKey(sa => sa.CreatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StockAuditItem>()
            .HasOne(sai => sai.StockAudit)
            .WithMany(sa => sa.Items)
            .HasForeignKey(sai => sai.StockAuditId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<StockAuditItem>()
            .HasOne(sai => sai.Batch)
            .WithMany()
            .HasForeignKey(sai => sai.BatchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<StockAuditItem>()
            .HasOne(sai => sai.Product)
            .WithMany()
            .HasForeignKey(sai => sai.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<GoodsReceiptRequest>()
            .HasIndex(r => r.ReceiptCode)
            .IsUnique();

        modelBuilder.Entity<GoodsReceiptRequest>()
            .HasOne(r => r.Branch)
            .WithMany()
            .HasForeignKey(r => r.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<GoodsReceiptRequest>()
            .HasOne(r => r.Product)
            .WithMany()
            .HasForeignKey(r => r.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<GoodsReceiptRequest>()
            .HasOne(r => r.CreatedByUser)
            .WithMany()
            .HasForeignKey(r => r.CreatedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<GoodsReceiptRequest>()
            .HasOne(r => r.ApprovedByUser)
            .WithMany()
            .HasForeignKey(r => r.ApprovedByUserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<GoodsReceiptRequest>()
            .HasOne(r => r.CreatedBatch)
            .WithMany()
            .HasForeignKey(r => r.CreatedBatchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Order>()
            .HasIndex(o => o.OrderCode)
            .IsUnique();

        modelBuilder.Entity<Order>()
            .HasOne(o => o.Branch)
            .WithMany(b => b.Orders)
            .HasForeignKey(o => o.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Order>()
            .HasOne(o => o.CustomerUser)
            .WithMany()
            .HasForeignKey(o => o.CustomerUserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Order>()
            .HasOne(o => o.StaffUser)
            .WithMany()
            .HasForeignKey(o => o.StaffUserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Order>()
            .HasOne(o => o.Voucher)
            .WithMany()
            .HasForeignKey(o => o.VoucherId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderItem>()
            .HasOne(oi => oi.Order)
            .WithMany(o => o.Items)
            .HasForeignKey(oi => oi.OrderId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<OrderItem>()
            .HasOne(oi => oi.Product)
            .WithMany()
            .HasForeignKey(oi => oi.ProductId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<OrderItem>()
            .HasOne(oi => oi.Batch)
            .WithMany()
            .HasForeignKey(oi => oi.BatchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Voucher>()
            .HasIndex(v => v.Code)
            .IsUnique();

        modelBuilder.Entity<Voucher>()
            .HasOne(v => v.Branch)
            .WithMany(b => b.Vouchers)
            .HasForeignKey(v => v.BranchId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<Voucher>()
            .HasOne(v => v.TargetProduct)
            .WithMany()
            .HasForeignKey(v => v.TargetProductId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<CustomerLoyalty>()
            .HasIndex(cl => cl.PhoneNumber)
            .IsUnique();

        modelBuilder.Entity<CustomerLoyalty>()
            .HasOne(cl => cl.User)
            .WithOne(u => u.Loyalty)
            .HasForeignKey<CustomerLoyalty>(cl => cl.UserId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<PointTransaction>()
            .HasOne(pt => pt.CustomerLoyalty)
            .WithMany(cl => cl.PointTransactions)
            .HasForeignKey(pt => pt.CustomerLoyaltyId)
            .OnDelete(DeleteBehavior.Cascade);

        modelBuilder.Entity<PointTransaction>()
            .HasOne(pt => pt.Order)
            .WithMany()
            .HasForeignKey(pt => pt.OrderId)
            .OnDelete(DeleteBehavior.Restrict);

        modelBuilder.Entity<UserNotification>()
            .HasIndex(n => new { n.TargetPhone, n.CreatedAt });

        modelBuilder.Entity<UserNotification>()
            .HasIndex(n => new { n.TargetBranchId, n.CreatedAt });

        modelBuilder.Entity<UserNotification>()
            .HasIndex(n => new { n.TargetAudience, n.CreatedAt });
    }
}
