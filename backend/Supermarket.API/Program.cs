using System.IO.Compression;
using System.Security.Claims;
using System.Text;
using FluentValidation;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.ResponseCompression;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi.Models;
using Npgsql;
using Supermarket.API.Data;
using Supermarket.API.DTOs;
using Supermarket.API.Hubs;
using Supermarket.API.Middlewares;
using Supermarket.API.Repositories;
using Supermarket.API.Services;

AppContext.SetSwitch("Npgsql.EnableLegacyTimestampBehavior", true);

var builder = WebApplication.CreateBuilder(args);

var renderPort = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(renderPort) && string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("ASPNETCORE_URLS")))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{renderPort}");
}

static string BuildPostgresConnectionString(string raw)
{
    var trimmed = raw.Trim();
    if (!trimmed.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
        && !trimmed.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
    {
        return trimmed;
    }

    var uri = new Uri(trimmed);
    var userInfo = uri.UserInfo.Split(':', 2);
    var csb = new NpgsqlConnectionStringBuilder
    {
        Host = uri.Host,
        Port = uri.Port > 0 ? uri.Port : 5432,
        Database = Uri.UnescapeDataString(uri.AbsolutePath.TrimStart('/')),
        Username = userInfo.Length > 0 ? Uri.UnescapeDataString(userInfo[0]) : string.Empty,
        Password = userInfo.Length > 1 ? Uri.UnescapeDataString(userInfo[1]) : string.Empty,
        SslMode = SslMode.Require
    };

    if (!string.IsNullOrWhiteSpace(uri.Query))
    {
        var pairs = uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries);
        foreach (var pair in pairs)
        {
            var kv = pair.Split('=', 2);
            if (kv.Length != 2) continue;
            var k = Uri.UnescapeDataString(kv[0]).Trim().ToLowerInvariant();
            var v = Uri.UnescapeDataString(kv[1]).Trim();
            if (k == "sslmode" && Enum.TryParse<SslMode>(v, true, out var parsedSsl))
            {
                csb.SslMode = parsedSsl;
            }
        }
    }

    return csb.ConnectionString;
}

// 1. Database (EF Core 10 + PostgreSQL (Neon/Render) or SQL Server 2022)
var rawConnectionString = Environment.GetEnvironmentVariable("DATABASE_URL");
if (string.IsNullOrWhiteSpace(rawConnectionString))
{
    rawConnectionString = builder.Configuration.GetConnectionString("DefaultConnection");
}
if (string.IsNullOrWhiteSpace(rawConnectionString))
{
    rawConnectionString = "Server=localhost,1433;Database=SupermarketO2ODb;User Id=sa;Password=YourStrong@Passw0rd2026;TrustServerCertificate=True;MultipleActiveResultSets=true";
}

var isPostgres = rawConnectionString.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase)
    || rawConnectionString.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase)
    || rawConnectionString.Contains("Host=", StringComparison.OrdinalIgnoreCase);

if (isPostgres)
{
    var pgConnectionString = BuildPostgresConnectionString(rawConnectionString);
    builder.Services.AddDbContext<AppDbContext>(options =>
        options.UseNpgsql(pgConnectionString));
}
else
{
    builder.Services.AddDbContext<AppDbContext>(options =>
        options.UseSqlServer(rawConnectionString));
}

// 2. Repositories, UnitOfWork & Services
builder.Services.AddScoped<IUnitOfWork, UnitOfWork>();
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IInventoryService, InventoryService>();
builder.Services.AddScoped<IOrderService, OrderService>();
builder.Services.AddScoped<IReportService, ReportService>();
builder.Services.AddScoped<INotificationService, NotificationService>();
builder.Services.AddValidatorsFromAssemblyContaining<RegisterRequestValidator>();

var rawAiBaseUrl = (builder.Configuration["AiService:BaseUrl"] ?? "http://localhost:8000").Trim();
if (!rawAiBaseUrl.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
    && !rawAiBaseUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
{
    if (rawAiBaseUrl.Contains(".onrender.com", StringComparison.OrdinalIgnoreCase))
        rawAiBaseUrl = $"https://{rawAiBaseUrl}";
    else if (!string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("RENDER"))
             && !rawAiBaseUrl.Contains('.')
             && !rawAiBaseUrl.Contains(':'))
        rawAiBaseUrl = $"https://{rawAiBaseUrl}.onrender.com";
    else
        rawAiBaseUrl = $"http://{rawAiBaseUrl}";
}
builder.Services.AddHttpClient<IAiIntegrationService, AiIntegrationService>(client =>
{
    client.BaseAddress = new Uri(rawAiBaseUrl);
    client.Timeout = TimeSpan.FromSeconds(90);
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

// 4. CORS (for Web Portal, Mobile App & SignalR Real-time Hub) & Response Compression
builder.Services.AddResponseCompression(options =>
{
    options.EnableForHttps = true;
    options.Providers.Add<BrotliCompressionProvider>();
    options.Providers.Add<GzipCompressionProvider>();
});
builder.Services.Configure<BrotliCompressionProviderOptions>(options =>
{
    options.Level = CompressionLevel.Fastest;
});
builder.Services.Configure<GzipCompressionProviderOptions>(options =>
{
    options.Level = CompressionLevel.Fastest;
});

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
app.UseResponseCompression();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers.Append("Cache-Control", "public,max-age=604800,stale-while-revalidate=86400");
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
    for (int attempt = 1; attempt <= 3; attempt++)
    {
        try
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await SeedData.InitializeAsync(db);
            logger.LogInformation("Database initialized and seeded successfully.");
            break;
        }
        catch (Exception ex) when (attempt < 3)
        {
            logger.LogWarning(ex, "Database not ready on attempt {Attempt}/3, retrying in 3s...", attempt);
            await Task.Delay(TimeSpan.FromSeconds(3));
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Could not auto-seed database on startup (ensure database is reachable).");
        }
    }
}

app.Run();
