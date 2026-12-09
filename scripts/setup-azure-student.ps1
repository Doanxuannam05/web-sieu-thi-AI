param(
    [string]$Location = "southeastasia",
    [string]$ResourceGroup = "rg-winmart-dn",
    [string]$SqlAdminUser = "winmartadmin",
    [string]$SqlAdminPassword = "",
    [string]$GeminiApiKey = "",
    [string]$JwtSecretKey = "SuperSecretKeyForGraduationThesisSupermarketO2O2026!",
    [string]$UniqueSuffix = ""
)

$ErrorActionPreference = "Stop"

foreach ($azDir in @(
    "C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin",
    "C:\Program Files (x86)\Microsoft SDKs\Azure\CLI2\wbin"
)) {
    if ((Test-Path $azDir) -and ($env:Path -notlike "*$azDir*")) {
        $env:Path = "$azDir;$env:Path"
    }
}

if (-not (Get-Command az -ErrorAction SilentlyContinue)) {
    throw "Chua cai Azure CLI (az). Cai dat tai: https://learn.microsoft.com/cli/azure/install-azure-cli"
}

Write-Host "Kiem tra dang nhap Azure CLI..." -ForegroundColor Cyan
$account = az account show --output json 2>$null | ConvertFrom-Json
if (-not $account) {
    Write-Host "Chua dang nhap Azure, dang mo trinh duyet..." -ForegroundColor Yellow
    az login | Out-Null
    $account = az account show --output json | ConvertFrom-Json
}
$subId = $account.id
Write-Host "Subscription: $($account.name) ($subId)" -ForegroundColor Green

if ([string]::IsNullOrWhiteSpace($UniqueSuffix)) {
    $UniqueSuffix = (Get-Random -Minimum 10000 -Maximum 99999).ToString()
}

if ([string]::IsNullOrWhiteSpace($SqlAdminPassword)) {
    $SqlAdminPassword = "WinMart@${UniqueSuffix}!2026"
    Write-Host "Tu dong sinh mat khau Azure SQL: $SqlAdminPassword" -ForegroundColor Yellow
}

$acrName = "acrwinmart$UniqueSuffix"
$sqlServerName = "sql-winmart-$UniqueSuffix"
$sqlDbName = "SupermarketO2ODb"
$envName = "cae-winmart-dn"
$aiAppName = "supermarket-ai-service"
$apiAppName = "supermarket-backend-api"
$repoRoot = Split-Path -Parent $PSScriptRoot

Write-Host "`n[1/7] Dang ky cac Resource Provider & cai extension containerapp..." -ForegroundColor Cyan
az provider register --namespace Microsoft.App --wait | Out-Null
az provider register --namespace Microsoft.ContainerRegistry --wait | Out-Null
az provider register --namespace Microsoft.Sql --wait | Out-Null
az provider register --namespace Microsoft.OperationalInsights --wait | Out-Null
az extension add --name containerapp --upgrade --only-show-errors | Out-Null

Write-Host "[2/7] Tao Resource Group $ResourceGroup ($Location)..." -ForegroundColor Cyan
az group create --name $ResourceGroup --location $Location --output none

Write-Host "[3/7] Tao Azure Container Registry ($acrName)..." -ForegroundColor Cyan
az acr create --resource-group $ResourceGroup --name $acrName --sku Basic --admin-enabled true --output none
$acrServer = "$acrName.azurecr.io"
$acrPass = az acr credential show --name $acrName --query "passwords[0].value" -o tsv

Write-Host "[4/7] Tao Azure SQL Server & Database ($sqlDbName)..." -ForegroundColor Cyan
az sql server create `
    --name $sqlServerName `
    --resource-group $ResourceGroup `
    --location $Location `
    --admin-user $SqlAdminUser `
    --admin-password $SqlAdminPassword `
    --output none

az sql server firewall-rule create `
    --resource-group $ResourceGroup `
    --server $sqlServerName `
    --name AllowAzureServices `
    --start-ip-address 0.0.0.0 `
    --end-ip-address 0.0.0.0 `
    --output none

try {
    az sql db create `
        --resource-group $ResourceGroup `
        --server $sqlServerName `
        --name $sqlDbName `
        --use-free-limit `
        --free-limit-exhaustion-behavior AutoPause `
        --output none
    Write-Host "Da tao Azure SQL Database (Free limit offer)." -ForegroundColor Green
} catch {
    Write-Host "Free limit khong kha dung tren subscription nay, chuyen sang goi Basic (5 DTU)..." -ForegroundColor Yellow
    az sql db create `
        --resource-group $ResourceGroup `
        --server $sqlServerName `
        --name $sqlDbName `
        --service-objective Basic `
        --output none
}

$sqlConn = "Server=tcp:$sqlServerName.database.windows.net,1433;Initial Catalog=$sqlDbName;Persist Security Info=False;User ID=$SqlAdminUser;Password=$SqlAdminPassword;MultipleActiveResultSets=True;Encrypt=True;TrustServerCertificate=False;Connection Timeout=30;"

Write-Host "[5/7] Build 2 Docker image truc tiep tren ACR Cloud..." -ForegroundColor Cyan
az acr build --registry $acrName --image "supermarket-ai-service:latest" (Join-Path $repoRoot "ai-service")
az acr build --registry $acrName --image "supermarket-backend-api:latest" (Join-Path $repoRoot "backend\Supermarket.API")

Write-Host "[6/7] Tao Container Apps Environment & deploy 2 service..." -ForegroundColor Cyan
az containerapp env create `
    --name $envName `
    --resource-group $ResourceGroup `
    --location $Location `
    --output none

az containerapp create `
    --name $aiAppName `
    --resource-group $ResourceGroup `
    --environment $envName `
    --image "$acrServer/supermarket-ai-service:latest" `
    --registry-server $acrServer `
    --registry-username $acrName `
    --registry-password $acrPass `
    --target-port 8000 `
    --ingress internal `
    --min-replicas 0 `
    --max-replicas 1 `
    --cpu 0.5 `
    --memory 1.0Gi `
    --env-vars "GEMINI_API_KEY=$GeminiApiKey" "GEMINI_MODEL=gemini-2.5-flash" `
    --output none

$aiFqdn = az containerapp show --name $aiAppName --resource-group $ResourceGroup --query "properties.configuration.ingress.fqdn" -o tsv
$aiInternalUrl = "http://$aiFqdn"

az containerapp create `
    --name $apiAppName `
    --resource-group $ResourceGroup `
    --environment $envName `
    --image "$acrServer/supermarket-backend-api:latest" `
    --registry-server $acrServer `
    --registry-username $acrName `
    --registry-password $acrPass `
    --target-port 8080 `
    --ingress external `
    --min-replicas 1 `
    --max-replicas 2 `
    --cpu 0.5 `
    --memory 1.0Gi `
    --env-vars `
        "ASPNETCORE_ENVIRONMENT=Production" `
        "ASPNETCORE_URLS=http://+:8080" `
        "ConnectionStrings__DefaultConnection=$sqlConn" `
        "AiService__BaseUrl=$aiInternalUrl" `
        "Jwt__SecretKey=$JwtSecretKey" `
        "Jwt__Issuer=SupermarketAPI" `
        "Jwt__Audience=SupermarketClients" `
    --output none

$backendFqdn = az containerapp show --name $apiAppName --resource-group $ResourceGroup --query "properties.configuration.ingress.fqdn" -o tsv
$backendApiUrl = "https://$backendFqdn/api"

Write-Host "[7/7] Tao Service Principal cho GitHub Actions auto-deploy..." -ForegroundColor Cyan
$spJson = az ad sp create-for-rbac `
    --name "sp-winmart-github-$UniqueSuffix" `
    --role contributor `
    --scopes "/subscriptions/$subId/resourceGroups/$ResourceGroup" `
    --json-auth

Write-Host "`n================================================================" -ForegroundColor Green
Write-Host "HOAN TAT TRIEN KHAI AZURE FOR STUDENTS!" -ForegroundColor Green
Write-Host "================================================================" -ForegroundColor Green
Write-Host "1) Gan bien moi truong nay cho Vercel (Settings -> Environment Variables):"
Write-Host "   VITE_API_URL=$backendApiUrl" -ForegroundColor Yellow
Write-Host ""
Write-Host "2) Gan cho Mobile App (mobile-app/.env):"
Write-Host "   EXPO_PUBLIC_API_URL=$backendApiUrl" -ForegroundColor Yellow
Write-Host ""
Write-Host "3) Them 3 GitHub Secrets (Repo -> Settings -> Secrets and variables -> Actions) de tu dong cap nhat Backend/AI khi push code:"
Write-Host "   ACR_NAME = $acrName" -ForegroundColor Cyan
Write-Host "   AZURE_RESOURCE_GROUP = $ResourceGroup" -ForegroundColor Cyan
Write-Host "   AZURE_CREDENTIALS =" -ForegroundColor Cyan
Write-Host $spJson
Write-Host "================================================================" -ForegroundColor Green
