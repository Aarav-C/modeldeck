$stopOnly = $args -contains "stop"
Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  Where-Object CommandLine -like '*modeldeck.mjs*web*' |
  ForEach-Object { Stop-Process -Id $_.ProcessId }
if ($stopOnly) {
  foreach ($name in "ollama app.exe", "ollama.exe", "llama-server.exe", "LM Studio.exe") {
    taskkill /F /T /IM $name 2>$null | Out-Null
  }
  exit
}
# smaller KV cache, so larger contexts fit on small GPUs
$env:OLLAMA_FLASH_ATTENTION = "1"
$env:OLLAMA_KV_CACHE_TYPE = "q8_0"
if (-not (Get-Process "ollama*" -ErrorAction SilentlyContinue)) {
  $app = "$env:LOCALAPPDATA\Programs\Ollama\ollama app.exe"
  if (Test-Path $app) { Start-Process $app }
}

$node = (Get-Command node -ErrorAction SilentlyContinue).Source
if (-not $node) { $node = "C:\Program Files\nodejs\node.exe" }
New-Item -ItemType Directory -Force "$HOME\md-test", "$HOME\.modeldeck" | Out-Null
Start-Process $node -WindowStyle Hidden -WorkingDirectory "$HOME\md-test" `
  -ArgumentList "`"$PSScriptRoot\bin\modeldeck.mjs`" web" `
  -RedirectStandardError "$HOME\.modeldeck\error.log"
