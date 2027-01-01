# Instala el launcher recién creado, le ofrece una versión más nueva y comprueba que se actualiza solo.
# Necesita Windows y haber ejecutado antes "npm run dist".
$ErrorActionPreference = "Stop"
$nueva = "99.0.0"

npx electron-builder --win --publish never "-c.extraMetadata.version=$nueva" "-c.directories.output=release-nueva"
if ($LASTEXITCODE) { throw "No se pudo crear la versión $nueva" }

$actual = (Get-Content package.json | ConvertFrom-Json).version
Start-Process (Get-Item "release/FiscoLauncher-$actual-*.exe").FullName -ArgumentList "/S" -Wait
$dir = "$env:LOCALAPPDATA\Programs\fiscolauncher"
$exe = "$dir\FiscoLauncher.exe"
function Version { (Get-Item $exe -ErrorAction SilentlyContinue).VersionInfo.ProductVersion }
function Esperar($que, $segundos, $condicion) {
  for ($i = 0; $i -lt $segundos; $i++) {
    if (& $condicion) { Write-Host "Bien: $que"; return }
    Start-Sleep 1
  }
  throw "No se ha cumplido: $que (versión instalada: $(Version))"
}
Esperar "instalada la $actual" 60 { "$(Version)" -like "$actual*" }

# Lo único que cambia respecto a un jugador es de dónde se descarga: de aquí y no de GitHub.
$config = "$dir\resources\app-update.yml"
if (-not (Select-String -Path $config -Pattern "provider: github" -Quiet)) { throw "El launcher no busca en GitHub" }
$cache = (Select-String -Path $config -Pattern "updaterCacheDirName: (.+)").Matches[0].Groups[1].Value.Trim()
Set-Content $config "provider: generic`nurl: http://127.0.0.1:8123`nupdaterCacheDirName: $cache"
$web = Start-Process python -ArgumentList "-m", "http.server", "8123", "--bind", "127.0.0.1", "-d", "release-nueva" -PassThru -RedirectStandardError web.log -RedirectStandardOutput web-salida.log
try {
  Esperar "servida la $nueva" 60 {
    try { (Invoke-WebRequest "http://127.0.0.1:8123/latest.yml" -TimeoutSec 2).StatusCode -eq 200 } catch { $false }
  }
  Start-Process $exe -RedirectStandardOutput launcher.log -RedirectStandardError launcher-errores.log
  $pendiente = "$env:LOCALAPPDATA\$cache\pending\update-info.json"
  Esperar "descargada la $nueva" 120 { Test-Path $pendiente }
  Start-Sleep 5
  # Cierra la ventana como lo haría el jugador.
  Get-Process FiscoLauncher | Where-Object MainWindowHandle -ne 0 | ForEach-Object { [void]$_.CloseMainWindow() }
  Esperar "instalada la $nueva al cerrar" 120 { "$(Version)" -like "$nueva*" }
} catch {
  Get-Process FiscoLauncher -ErrorAction SilentlyContinue | Format-Table Id, MainWindowHandle, MainWindowTitle
  Get-Content web.log, web-salida.log, launcher.log, launcher-errores.log -ErrorAction SilentlyContinue
  Get-ChildItem "$env:LOCALAPPDATA\$cache" -Recurse -ErrorAction SilentlyContinue | Select-Object FullName, Length
  throw
} finally {
  Stop-Process $web -ErrorAction SilentlyContinue
}
