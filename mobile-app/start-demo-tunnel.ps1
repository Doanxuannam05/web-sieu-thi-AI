$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$runtimeConfigPath = Join-Path $PSScriptRoot 'src\config\runtimeConfig.ts'
$dotEnvPath = Join-Path $PSScriptRoot '.env'

function Load-DotEnv {
    param([string]$Path)
    if (-not (Test-Path $Path)) { return }
    foreach ($rawLine in Get-Content $Path) {
        $line = $rawLine.Trim()
        if (-not $line -or $line.StartsWith('#')) { continue }
        $idx = $line.IndexOf('=')
        if ($idx -lt 1) { continue }
        $key = $line.Substring(0, $idx).Trim()
        $val = $line.Substring($idx + 1).Trim()
        if (($val.StartsWith('"') -and $val.EndsWith('"')) -or ($val.StartsWith("'") -and $val.EndsWith("'"))) {
            if ($val.Length -ge 2) { $val = $val.Substring(1, $val.Length - 2) }
        }
        $existing = [Environment]::GetEnvironmentVariable($key, 'Process')
        if ([string]::IsNullOrWhiteSpace($existing) -and -not [string]::IsNullOrWhiteSpace($val)) {
            [Environment]::SetEnvironmentVariable($key, $val, 'Process')
        }
    }
}

function Write-RuntimeConfig {
    param(
        [string]$Url,
        [string]$Mode = 'auto'
    )
    $content = @(
        '// Auto-updated at runtime by start-demo-tunnel.ps1 or start-lan.ps1.'
        '// Leave empty to use mobile-app/.env or automatic LAN detection.'
        "export const RUNTIME_API_URL = '$Url';"
        "export const RUNTIME_NETWORK_MODE: 'auto' | 'tunnel' | 'lan' = '$Mode';"
    ) -join "`r`n"
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText($runtimeConfigPath, $content + "`r`n", $utf8NoBom)
}

function Find-Executable {
    param(
        [string]$CommandName,
        [string[]]$FallbackPaths
    )
    $cmd = Get-Command $CommandName -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }

    foreach ($path in $FallbackPaths) {
        if (Test-Path $path) { return $path }
    }
    return $null
}

function Start-TunnelCandidate {
    param(
        [string]$Name,
        [string]$FilePath,
        [string[]]$Arguments,
        [string]$UrlRegex,
        [int]$TimeoutSeconds = 22
    )

    $id = [guid]::NewGuid().ToString('N').Substring(0, 8)
    $outLog = Join-Path $env:TEMP ("tunnel-{0}-out.log" -f $id)
    $errLog = Join-Path $env:TEMP ("tunnel-{0}-err.log" -f $id)

    Write-Host "Dang thu ket noi $Name..." -ForegroundColor Cyan

    $proc = $null
    try {
        $proc = Start-Process -FilePath $FilePath `
            -ArgumentList $Arguments `
            -RedirectStandardOutput $outLog `
            -RedirectStandardError $errLog `
            -NoNewWindow `
            -PassThru
        # Cache Process.Handle so PowerShell 5.1 populates ExitCode after process termination.
        $null = $proc.Handle

        $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
        while ((Get-Date) -lt $deadline) {
            foreach ($logFile in @($errLog, $outLog)) {
                if (Test-Path $logFile) {
                    $content = Get-Content $logFile -Raw -ErrorAction SilentlyContinue
                    if ($content -match $UrlRegex) {
                        return @{
                            Name    = $Name
                            Process = $proc
                            Url     = $Matches[0]
                            OutLog  = $outLog
                            ErrLog  = $errLog
                        }
                    }
                }
            }

            if ($proc.HasExited) { break }
            Start-Sleep -Milliseconds 400
        }

        if ($proc -and -not $proc.HasExited) {
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        }

        $exitInfo = if ($proc.HasExited) { "ExitCode=$($proc.ExitCode)" } else { "Timeout (${TimeoutSeconds}s)" }
        Write-Host "[Bo qua] $Name that bai ($exitInfo)." -ForegroundColor Yellow

        foreach ($logFile in @($errLog, $outLog)) {
            if (Test-Path $logFile) {
                $tail = Get-Content $logFile -Tail 12 -ErrorAction SilentlyContinue
                foreach ($line in $tail) {
                    if ($line -and $line.Trim()) {
                        Write-Host "  > $line" -ForegroundColor DarkYellow
                    }
                }
            }
        }
    }
    catch {
        if ($proc -and -not $proc.HasExited) {
            Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
        }
        Write-Host "[Bo qua] $Name loi khoi chay: $($_.Exception.Message)" -ForegroundColor Yellow
    }

    Remove-Item $outLog, $errLog -Force -ErrorAction SilentlyContinue
    return $null
}

Load-DotEnv -Path $dotEnvPath

$backendPort = if ($env:BACKEND_PORT) { $env:BACKEND_PORT } else { '5000' }
$cafeProto = if ($env:CAFE_TUNNEL_PROTOCOL) { $env:CAFE_TUNNEL_PROTOCOL } else { 'http2' }
$env:TUNNEL_TRANSPORT_PROTOCOL = $cafeProto
if (-not $env:EXPO_PUBLIC_NETWORK_MODE) {
    $env:EXPO_PUBLIC_NETWORK_MODE = 'tunnel'
}

try {
    $null = Invoke-WebRequest -Uri "http://localhost:${backendPort}/health" -TimeoutSec 3 -UseBasicParsing
    Write-Host "[OK] Backend API dang chay tai http://localhost:${backendPort}" -ForegroundColor Green
}
catch {
    Write-Host "[CANH BAO] Chua thay Backend API chay tai http://localhost:${backendPort}/health." -ForegroundColor Yellow
    Write-Host "  Hay dam bao docker-compose hoac dotnet run (port ${backendPort}) dang bat!" -ForegroundColor Yellow
}

$cloudflared = Find-Executable -CommandName 'cloudflared' -FallbackPaths @(
    'C:\Program Files (x86)\cloudflared\cloudflared.exe',
    'C:\Program Files\cloudflared\cloudflared.exe'
)
$sshExe = Find-Executable -CommandName 'ssh' -FallbackPaths @(
    'C:\Windows\System32\OpenSSH\ssh.exe'
)

$tunnel = $null
try {
    $presetApiUrl = $env:EXPO_PUBLIC_API_URL
    if (-not [string]::IsNullOrWhiteSpace($presetApiUrl)) {
        $apiUrl = $presetApiUrl.Trim().TrimEnd('/')
        if (-not $apiUrl.EndsWith('/api')) { $apiUrl = "$apiUrl/api" }
        Write-RuntimeConfig -Url $apiUrl -Mode 'tunnel'
        Write-Host "[OK] Su dung EXPO_PUBLIC_API_URL co dinh: $apiUrl" -ForegroundColor Green
    }
    else {
        if ($cloudflared) {
            $tunnel = Start-TunnelCandidate `
                -Name "Cloudflare Quick Tunnel ($cafeProto / IPv4)" `
                -FilePath $cloudflared `
                -Arguments @('tunnel', '--url', "http://localhost:${backendPort}", '--edge-ip-version', '4', '--no-autoupdate') `
                -UrlRegex 'https://[a-z0-9-]+\.trycloudflare\.com' `
                -TimeoutSeconds 22
        }

        if (-not $tunnel -and $sshExe) {
            $tunnel = Start-TunnelCandidate `
                -Name 'localhost.run (SSH)' `
                -FilePath $sshExe `
                -Arguments @('-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=NUL', '-o', 'ServerAliveInterval=30', '-o', 'BatchMode=yes', '-R', "80:localhost:${backendPort}", 'nokey@localhost.run') `
                -UrlRegex 'https://[a-z0-9-]+\.lhr\.life' `
                -TimeoutSeconds 22
        }

        if (-not $tunnel -and $sshExe) {
            $tunnel = Start-TunnelCandidate `
                -Name 'Pinggy (SSH Port 443)' `
                -FilePath $sshExe `
                -Arguments @('-p', '443', '-o', 'StrictHostKeyChecking=no', '-o', 'UserKnownHostsFile=NUL', '-o', 'ServerAliveInterval=30', '-o', 'BatchMode=yes', "-R0:localhost:${backendPort}", 'a.pinggy.io') `
                -UrlRegex 'https://[a-z0-9-]+\.a\.free\.pinggy\.link' `
                -TimeoutSeconds 22
        }

        if (-not $tunnel) {
            $tunnel = Start-TunnelCandidate `
                -Name 'Localtunnel (HTTPS Port 443)' `
                -FilePath 'cmd.exe' `
                -Arguments @('/c', "npx --yes localtunnel --port ${backendPort}") `
                -UrlRegex 'https://[a-z0-9-]+\.loca\.lt' `
                -TimeoutSeconds 25
        }

        if (-not $tunnel) {
            Write-Host ''
            Write-Host '[LOI] Khong mo duoc Tunnel nao (Wi-Fi quan cafe dang chan cac kenh tunnel).' -ForegroundColor Red
            Write-Host 'Goi y nhanh: Bat Hotspot 4G/5G tu iPhone cho laptop bat, sau do chay:' -ForegroundColor Yellow
            Write-Host '  npm run lan' -ForegroundColor Yellow
            exit 1
        }

        $apiUrl = "$($tunnel.Url)/api"
        $env:EXPO_PUBLIC_API_URL = $apiUrl
        Write-RuntimeConfig -Url $apiUrl -Mode 'tunnel'

        Write-Host ''
        Write-Host '============================================================' -ForegroundColor Green
        Write-Host "  Provider           : $($tunnel.Name)" -ForegroundColor Green
        Write-Host "  Che do mang        : Tunnel (Wi-Fi quan cafe / 5G)" -ForegroundColor Green
        Write-Host "  Backend Tunnel URL : $apiUrl" -ForegroundColor Green
        Write-Host '  Khoi dong Expo Go o che do --tunnel...' -ForegroundColor Cyan
        Write-Host '  Nhan Ctrl+C de dung ca Expo lan Tunnel.' -ForegroundColor DarkGray
        Write-Host '============================================================' -ForegroundColor Green
        Write-Host ''
    }

    npx expo start --tunnel -c
}
finally {
    Write-RuntimeConfig -Url '' -Mode 'auto'
    if ($tunnel) {
        if ($tunnel.Process -and -not $tunnel.Process.HasExited) {
            Stop-Process -Id $tunnel.Process.Id -Force -ErrorAction SilentlyContinue
        }
        Remove-Item $tunnel.OutLog, $tunnel.ErrLog -Force -ErrorAction SilentlyContinue
    }
}
