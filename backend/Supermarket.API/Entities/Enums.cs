namespace Supermarket.API.Entities;

public enum UserRole
{
    Admin = 1,
    StoreManager = 2,
    Staff = 3,
    Customer = 4
}

public enum OrderChannel
{
    POS = 1,
    Online = 2
}

public enum OrderFulfillmentType
{
    InStore = 1,
    Delivery = 2,
    ClickAndCollect = 3
}

public enum OrderStatus
{
    Pending = 1,
    Preparing = 2,
    ReadyForPickup = 3,
    Shipping = 4,
    Completed = 5,
    Cancelled = 6
}

public enum PaymentMethod
{
    Cash = 1,
    Card = 2,
    BankTransfer = 3,
    EWallet = 4
}

public enum InventoryTransactionType
{
    Import = 1,
    SalePOS = 2,
    SaleOnline = 3,
    DisposeExpired = 4,
    DisposeDamaged = 5,
    TransferOut = 6,
    TransferIn = 7,
    AuditAdjustment = 8
}

public enum StockAuditStatus
{
    Draft = 1,
    Finalized = 2
}

public enum VoucherType
{
    General = 1,
    Holiday = 2,
    NearExpiryClearance = 3
}

public enum DiscountType
{
    Percentage = 1,
    FixedAmount = 2
}

public enum PointTransactionType
{
    Earn = 1,
    Redeem = 2,
    Adjust = 3
}

public enum GoodsReceiptStatus
{
    PendingApproval = 1,
    Approved = 2,
    Rejected = 3
}
