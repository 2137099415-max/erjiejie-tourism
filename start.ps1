# One-click start: Spring Boot backend (8787) + Vite frontend (5173)
# Usage: .\start.ps1

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $root

# ===== Secrets: 只从环境变量或 .env 读取，本文件不保存任何密钥 =====
# 首次使用：复制 .env.example 为 .env，填入真实值（.env 已被 .gitignore 忽略）
$envFile = Join-Path $root ".env"
if (Test-Path $envFile) {
  foreach ($line in (Get-Content $envFile)) {
    $t = $line.Trim()
    if (-not $t -or $t.StartsWith("#")) { continue }
    $i = $t.IndexOf("=")
    if ($i -lt 1) { continue }
    $k = $t.Substring(0, $i).Trim()
    $v = $t.Substring($i + 1).Trim().Trim('"').Trim("'")
    if (-not [Environment]::GetEnvironmentVariable($k)) { Set-Item -Path "env:$k" -Value $v }
  }
}

$missing = @()
foreach ($k in @("TIANDITU_SERVER_KEY", "UAPI_KEY", "LLM_API_KEY")) {
  if (-not [Environment]::GetEnvironmentVariable($k)) { $missing += $k }
}
if ($missing.Count -gt 0) {
  Write-Host "[WARN] 缺少密钥：$($missing -join ', ')" -ForegroundColor Yellow
  Write-Host "       复制 .env.example 为 .env 后填入真实值（.env 不会入库）" -ForegroundColor Yellow
  Write-Host "       天地图/天气仍会启动，但相关接口会返回错误" -ForegroundColor Yellow
}

foreach ($port in @(8787, 5173)) {
  $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if ($conn) {
    Stop-Process -Id $conn[0].OwningProcess -Force -ErrorAction SilentlyContinue
    Start-Sleep -Milliseconds 500
  }
}

# ----- Backend -----
$jar = Join-Path $root "backend\target\travelguide-1.0.0.jar"
if (-not (Test-Path $jar)) {
  Write-Host "[build] building backend jar ..." -ForegroundColor Cyan
  Push-Location (Join-Path $root "backend")
  mvn -q -B -DskipTests package
  Pop-Location
}

Write-Host "[1/3] starting backend on 8787 ..." -ForegroundColor Cyan
Start-Process -FilePath "java" -ArgumentList "-jar",$jar -WorkingDirectory (Join-Path $root "backend") -WindowStyle Minimized

# ----- Frontend -----
if (-not (Test-Path (Join-Path $root "web\node_modules"))) {
  Write-Host "[build] installing frontend deps ..." -ForegroundColor Cyan
  Push-Location (Join-Path $root "web")
  npm install --no-audit --no-fund
  Pop-Location
}

Write-Host "[2/3] starting frontend on 5173 ..." -ForegroundColor Cyan
Start-Process -FilePath "cmd.exe" -ArgumentList "/c","npm run dev" -WorkingDirectory (Join-Path $root "web") -WindowStyle Minimized

# ----- Health checks -----
$backendOk = $false
for ($i = 0; $i -lt 40; $i++) {
  $probe = $null
  try { $probe = Invoke-WebRequest "http://127.0.0.1:8787/health" -TimeoutSec 3 -UseBasicParsing } catch { $probe = $null }
  if ($probe -and $probe.StatusCode -eq 200) { $backendOk = $true; break }
  Start-Sleep -Milliseconds 800
}

$frontendOk = $false
for ($i = 0; $i -lt 40; $i++) {
  $probe2 = $null
  try { $probe2 = Invoke-WebRequest "http://127.0.0.1:5173/" -TimeoutSec 3 -UseBasicParsing } catch { $probe2 = $null }
  if ($probe2 -and $probe2.StatusCode -eq 200) { $frontendOk = $true; break }
  Start-Sleep -Milliseconds 800
}

$llmOk = $false
$probe3 = $null
try { $probe3 = Invoke-WebRequest "http://127.0.0.1:3425/v1/models" -TimeoutSec 3 -UseBasicParsing -Headers @{ Authorization = "Bearer $env:LLM_API_KEY" } } catch { $probe3 = $null }
if ($probe3 -and $probe3.StatusCode -eq 200) { $llmOk = $true }

Write-Host ""
if ($backendOk) { Write-Host "[OK]   backend  http://127.0.0.1:8787" -ForegroundColor Green }
else            { Write-Host "[FAIL] backend did not start, check Java 17 + maven build" -ForegroundColor Red }

if ($frontendOk) { Write-Host "[OK]   frontend http://127.0.0.1:5173" -ForegroundColor Green }
else             { Write-Host "[FAIL] frontend did not start, check node/npm" -ForegroundColor Red }

if ($llmOk) { Write-Host "[OK]   LLM on 3425 (itinerary generation available)" -ForegroundColor Green }
else        { Write-Host "[WARN] LLM on 3425 NOT running - map/weather work, itinerary generation will fail" -ForegroundColor Yellow }

Write-Host ""
if ($frontendOk) {
  Write-Host "open: http://127.0.0.1:5173/" -ForegroundColor Yellow
  Start-Process "http://127.0.0.1:5173/"
}