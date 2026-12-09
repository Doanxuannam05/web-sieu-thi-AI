using System.Security.Claims;
using System.Text;
using FluentValidation;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Hubs;
using Supermarket.API.Middlewares;
using Supermarket.API.Repositories;
using Supermarket.API.Services;

var builder = WebApplication.CreateBuilder(args);

// 1. Database (EF Core 10 + SQL Server 2022)
var connectionString = builder.Configuration.GetConnectionString("DefaultConnection")
    ?? "Server=localhost,1433;Database=SupermarketO2ODb;User Id=sa;Password=YourStrong@Passw0rd2026;TrustServerCertificate=True;MultipleActiveResultSets=true";

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(connectionString, sqlOptions =>
        sqlOptions.EnableRetryOnFailure(
            maxRetryCount: 5,
            maxRetryDelay: TimeSpan.FromSeconds(10),
            errorNumbersToAdd: null)));

// 2. Repositories, UnitOfWork & Services
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IInventoryService, InventoryService>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<IReportService, ReportService>();
builder.Services.AddValidatorsFromAssemblyContaining<RegisterRequestValidator>();

var aiBaseUrl = builder.Configuration["AiService:BaseUrl"] ?? "http://localhost:8000";
builder.Services.AddHttpClient<IAiIntegrationService, AiIntegrationService>(client =>
{
    client.BaseAddress = new Uri(aiBaseUrl);
    client.Timeout = TimeSpan.FromSeconds(60);
});

// 3. JWT Authentication with SecurityStamp live validation
var jwtSection = builder.Configuration.GetSection("Jwt");
var secretKey = jwtSection["SecretKey"] ?? "SuperSecretKeyForGraduationThesisSupermarketO2O2026!";

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtSection["Issuer"] ?? "SupermarketAPI",
            ValidAudience = jwtSection["Audience"] ?? "SupermarketClients",
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(secretKey))
        };

        // Immediately reject tokens if Admin changed User's Role/Branch (SecurityStamp rotated)
        options.Events = new JwtBearerEvents
        {
            OnTokenValidated = async ctx =>
            {
                var userIdStr = ctx.Principal?.FindFirstValue(ClaimTypes.NameIdentifier);
                var tokenStamp = ctx.Principal?.FindFirstValue("security_stamp");
                if (int.TryParse(userIdStr, out var userId) && !string.IsNullOrEmpty(tokenStamp))
                {
                    var db = ctx.HttpContext.RequestServices.GetRequiredService<AppDbContext>();
                    var user = await db.Users.AsNoTracking()
                        .Where(u => u.Id == userId)
                        .Select(u => new { u.SecurityStamp, u.IsActive })
                        .FirstOrDefaultAsync();

                    if (user == null || !user.IsActive || user.SecurityStamp != tokenStamp)
                    {
                        ctx.Fail("Phiên đăng nhập đã hết hiệu lực do quyền hạn tài khoản vừa thay đổi.");
                    }
                }
            }
        };
    });

builder.Services.AddAuthorization();

// 4. CORS (for Web Portal, Mobile App & SignalR Real-time Hub)
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowClients", policy =>
    {
        policy.SetIsOriginAllowed(_ => true)
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials()
              .WithExposedHeaders("Content-Disposition", "X-Response-Time-Ms");
    });
});

// 5. Controllers, SignalR & Swagger
builder.Services.AddControllers();
builder.Services.AddSignalR();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen(c =>
{
    c.SwaggerDoc("v1", new OpenApiInfo
    {
        Title = "Supermarket O2O & AI Management API",
        Version = "v1",
        Description = "ASP.NET Core 10 N-Layer API cho hệ thống siêu thị đa chi nhánh O2O tích hợp FEFO & AI"
    });
    c.AddSecurityDefinition("Bearer", new OpenApiSecurityScheme
    {
        Name = "Authorization",
        Type = SecuritySchemeType.Http,
        Scheme = "bearer",
        BearerFormat = "JWT",
        In = ParameterLocation.Header,
        Description = "Nhập JWT token (không cần chữ Bearer)"
    });
    c.AddSecurityRequirement(new OpenApiSecurityRequirement
    {
        {
            new OpenApiSecurityScheme
            {
                Reference = new OpenApiReference { Type = ReferenceType.SecurityScheme, Id = "Bearer" }
            },
            Array.Empty<string>()
        }
    });
});

var app = builder.Build();

// Middleware Pipeline (Layer 2)
app.UseMiddleware<RequestTimingMiddleware>();
app.UseMiddleware<GlobalExceptionMiddleware>();

app.UseSwagger();
app.UseSwaggerUI();

app.UseCors("AllowClients");
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers.Append("Cache-Control", "public,max-age=86400");
    }
});
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapHub<RealtimeHub>("/hubs/realtime");

app.MapGet("/health", () => Results.Ok(new { status = "healthy", service = "Supermarket.API", timestamp = DateTime.UtcNow }));

// Auto-initialize database & seed demo data on startup
using (var scope = app.Services.CreateScope())
{
    var logger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
    try
    {
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        await SeedData.InitializeAsync(db);
        logger.LogInformation("Database initialized and seeded successfully.");
    }
    catch (Exception ex)
    {
        logger.LogWarning(ex, "Could not auto-seed database on startup (ensure SQL Server is running).");
    }
}

app.Run();
