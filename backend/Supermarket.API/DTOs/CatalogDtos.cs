namespace Supermarket.API.DTOs;

public record BranchDto(
    int Id,
    string Code,
    string Name,
    string Address,
    string? PhoneNumber,
    double Latitude,
    double Longitude,
    bool IsActive
);

public record CreateBranchRequest(
    string Code,
    string Name,
    string Address,
    string? PhoneNumber,
    double Latitude,
    double Longitude
);

public record UpdateBranchRequest(
    string Name,
    string Address,
    string? PhoneNumber,
    double Latitude,
    double Longitude,
    bool IsActive
);

public record CategoryDto(int Id, string Name, string Slug, string? Description, string? Icon, int ProductCount = 0);
public record CreateCategoryRequest(string Name, string Slug, string? Description, string? Icon);

public record ProductDto(
    int Id,
    string Barcode,
    string Name,
    int CategoryId,
    string CategoryName,
    string Unit,
    decimal BasePrice,
    string? ImageUrl,
    string? Description,
    string? NutritionTags,
    bool IsActive
);

public record CreateProductRequest(
    string Barcode,
    string Name,
    int CategoryId,
    string Unit,
    decimal BasePrice,
    string? ImageUrl,
    string? Description,
    string? NutritionTags
);

public record UpdateProductRequest(
    string Name,
    int CategoryId,
    string Unit,
    decimal BasePrice,
    string? ImageUrl,
    string? Description,
    string? NutritionTags,
    bool IsActive
);

public record BranchProductStockDto(
    int ProductId,
    string Barcode,
    string Name,
    int CategoryId,
    string CategoryName,
    string Unit,
    decimal EffectivePrice,
    decimal BasePrice,
    string? ImageUrl,
    string? Description,
    string? NutritionTags,
    bool IsAvailable,
    int TotalStock,
    DateTime? NearestExpiryDate,
    bool HasNearExpiryBatch
);

public record UpdateBranchProductRequest(
    decimal? BranchPrice,
    bool IsAvailable
);
