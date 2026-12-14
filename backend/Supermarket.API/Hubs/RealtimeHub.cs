using System.Text.RegularExpressions;
using Microsoft.AspNetCore.SignalR;

namespace Supermarket.API.Hubs;

public static class PhoneNormalizer
{
    public static string? Normalize(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return null;
        var s = raw.Trim();
        if (s.StartsWith("FRESHMART:MEMBER:", StringComparison.OrdinalIgnoreCase))
            s = s["FRESHMART:MEMBER:".Length..];
        else if (s.StartsWith("WINMART:MEMBER:", StringComparison.OrdinalIgnoreCase))
            s = s["WINMART:MEMBER:".Length..];

        s = Regex.Replace(s, @"[\s\-\.\(\)]", "");
        if (s.StartsWith("+84"))
            s = "0" + s[3..];
        else if (s.StartsWith("84") && s.Length == 11)
            s = "0" + s[2..];

        return string.IsNullOrWhiteSpace(s) ? null : s;
    }
}

public class RealtimeHub : Hub
{
    public override async Task OnConnectedAsync()
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, "all");
        await base.OnConnectedAsync();
    }

    public async Task JoinPhoneGroup(string phoneNumber)
    {
        var normalized = PhoneNormalizer.Normalize(phoneNumber);
        if (!string.IsNullOrEmpty(normalized))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, $"phone:{normalized}");
        }
    }

    public async Task LeavePhoneGroup(string phoneNumber)
    {
        var normalized = PhoneNormalizer.Normalize(phoneNumber);
        if (!string.IsNullOrEmpty(normalized))
        {
            await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"phone:{normalized}");
        }
    }

    public async Task JoinBranchGroup(int branchId)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, $"branch:{branchId}");
    }

    public async Task JoinStaffBranchGroup(int branchId)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, $"staff-branch:{branchId}");
    }

    public async Task LeaveBranchGroup(int branchId)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, $"branch:{branchId}");
    }

    public async Task JoinAdminGroup()
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, "admin");
    }

    public async Task JoinRoleGroup(string role)
    {
        var clean = (role ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(clean)) return;

        await Groups.AddToGroupAsync(Context.ConnectionId, $"role:{clean}");
        if (clean is "Admin" or "StoreManager" or "Staff")
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, "role:Internal");
        }
    }
}
