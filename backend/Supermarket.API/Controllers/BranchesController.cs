using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Entities;

namespace Supermarket.API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class BranchesController : ControllerBase
{
    private readonly AppDbContext _context;

    public BranchesController(AppDbContext context)
    {
        _context = context;
    }

    [HttpGet]
    public async Task<ActionResult<List<BranchDto>>> GetAll([FromQuery] bool includeInactive = false)
    {
        var query = _context.Branches.AsNoTracking().AsQueryable();
        if (!includeInactive)
            query = query.Where(b => b.IsActive);

        var list = await query.OrderBy(b => b.Code)
            .Select(b => new BranchDto(b.Id, b.Code, b.Name, b.Address, b.PhoneNumber, b.Latitude, b.Longitude, b.IsActive))
            .ToListAsync();
        return Ok(list);
    }

    [Authorize(Roles = "Admin")]
    [HttpPost]
    public async Task<ActionResult<BranchDto>> Create([FromBody] CreateBranchRequest request)
    {
        var code = request.Code.Trim().ToUpperInvariant();
        if (await _context.Branches.AnyAsync(b => b.Code == code))
            return BadRequest(new { error = $"Mã chi nhánh '{code}' đã tồn tại." });

        var branch = new Branch
        {
            Code = code,
            Name = request.Name.Trim(),
            Address = request.Address.Trim(),
            PhoneNumber = request.PhoneNumber?.Trim(),
            Latitude = request.Latitude,
            Longitude = request.Longitude,
            IsActive = true
        };
        _context.Branches.Add(branch);
        await _context.SaveChangesAsync();

        return Ok(new BranchDto(branch.Id, branch.Code, branch.Name, branch.Address, branch.PhoneNumber, branch.Latitude, branch.Longitude, branch.IsActive));
    }

    [Authorize(Roles = "Admin")]
    [HttpPut("{id:int}")]
    public async Task<ActionResult<BranchDto>> Update(int id, [FromBody] UpdateBranchRequest request)
    {
        var branch = await _context.Branches.FindAsync(id)
            ?? throw new KeyNotFoundException("Không tìm thấy chi nhánh.");

        branch.Name = request.Name.Trim();
        branch.Address = request.Address.Trim();
        branch.PhoneNumber = request.PhoneNumber?.Trim();
        branch.Latitude = request.Latitude;
        branch.Longitude = request.Longitude;
        branch.IsActive = request.IsActive;

        await _context.SaveChangesAsync();
        return Ok(new BranchDto(branch.Id, branch.Code, branch.Name, branch.Address, branch.PhoneNumber, branch.Latitude, branch.Longitude, branch.IsActive));
    }
}
