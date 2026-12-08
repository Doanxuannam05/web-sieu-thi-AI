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

function Get-WifiIpv4 {
    $lines = ipconfig
    $inWifi = $false
    foreach ($line in $lines) {
        if ($line -match '^\S.*adapter\s+(.+):') {
            $adapterName = $Matches[1]
            $inWifi = ($adapterName -match 'Wi-Fi|Wireless') -and ($adapterName -notmatch 'vEthernet|WSL|Virtual|Hyper-V')
            continue
        }
        if ($inWifi -and $line -match 'IPv4 Address[^\d]*(\d{1,3}(?:\.\d{1,3}){3})') {
            $ip = $Matches[1]
            if ($ip -ne '127.0.0.1' -and $ip -notlike '169.254.*') {
                return $ip
            }
        }
    }
    return $null
}

Load-DotEnv -Path $dotEnvPath
$backendPort = if ($env:BACKEND_PORT) { $env:BACKEND_PORT } else { '5000' }

$wifiIp = Get-WifiIpv4
if (-not $wifiIp) {
    Write-Host '[LOI] Khong tim thay IPv4 cua card Wi-Fi. Kiem tra ket noi Wi-Fi/Hotspot.' -ForegroundColor Red
    exit 1
}

try {
    $null = Invoke-WebRequest -Uri "http://localhost:${backendPort}/health" -TimeoutSec 3 -UseBasicParsing
    Write-Host "[OK] Backend API dang chay tai http://localhost:${backendPort}" -ForegroundColor Green
}
catch {
    Write-Host "[CANH BAO] Chua thay Backend API chay tai http://localhost:${backendPort}/health." -ForegroundColor Yellow
}

$apiUrl = "http://${wifiIp}:${backendPort}/api"

try {
    Write-RuntimeConfig -Url $apiUrl -Mode 'lan'
    $env:REACT_NATIVE_PACKAGER_HOSTNAME = $wifiIp
    $env:EXPO_PUBLIC_API_URL = $apiUrl
    $env:EXPO_PUBLIC_NETWORK_MODE = 'lan'

    Write-Host ''
    Write-Host '============================================================' -ForegroundColor Green
    Write-Host "  Wi-Fi IPv4       : $wifiIp" -ForegroundColor Green
    Write-Host "  Expo Metro       : exp://${wifiIp}:8081" -ForegroundColor Green
    Write-Host "  Backend API URL  : $apiUrl" -ForegroundColor Green
    Write-Host '  Nhan Ctrl+C de dung Expo.' -ForegroundColor DarkGray
    Write-Host '============================================================' -ForegroundColor Green
    Write-Host ''

    npx expo start -c
}
finally {
    Write-RuntimeConfig -Url '' -Mode 'auto'
}
