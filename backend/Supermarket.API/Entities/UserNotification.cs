using System.ComponentModel.DataAnnotations;

namespace Supermarket.API.Entities;

public class UserNotification
{
    public int Id { get; set; }

    [Required, MaxLength(180)]
    public string Title { get; set; } = string.Empty;

    [Required, MaxLength(600)]
    public string Body { get; set; } = string.Empty;

    [Required, MaxLength(30)]
    public string Type { get; set; } = "System";

    [Required, MaxLength(30)]
    public string TargetAudience { get; set; } = "All";

    [MaxLength(20)]
    public string? TargetPhone { get; set; }

    public int? TargetBranchId { get; set; }

    [MaxLength(250)]
    public string? ActionUrl { get; set; }

    public bool IsRead { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
