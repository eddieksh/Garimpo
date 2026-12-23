# Passa o Microsoft Defender, com as definicoes do dia e a protecao em nuvem ligada, em um instalador
# (ou no zip dele, ou no pacote da Store) e em tudo o que ha dentro, marcado como baixado da internet, como no PC de quem baixa.
# Falha se achar algo, ou se o antivirus nao estiver funcionando (testado com o arquivo EICAR, inofensivo).
# pwsh scripts/defender.ps1 <instalador.exe ou Garimpo.zip>
param([Parameter(Mandatory)][string]$Setup)
$mp = Get-ChildItem "$env:ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe" -ErrorAction SilentlyContinue | Sort-Object FullName | Select-Object -Last 1 -ExpandProperty FullName
if (-not $mp) { $mp = "$env:ProgramFiles\Windows Defender\MpCmdRun.exe" }
# Em algumas maquinas de teste o servico comeca parado: sem ele, nada e verificado.
for ($i = 0; $i -lt 12 -and -not (Get-MpComputerStatus -ErrorAction SilentlyContinue).AntivirusEnabled; $i++) {
  Start-Service WinDefend -ErrorAction SilentlyContinue
  Start-Sleep 5
}
& $mp -SignatureUpdate
Set-MpPreference -MAPSReporting Advanced -CloudBlockLevel High -CloudExtendedTimeout 50 -DisableArchiveScanning $false -ErrorAction Continue
Get-MpComputerStatus | Format-List AntivirusEnabled, RealTimeProtectionEnabled, AMEngineVersion, AntivirusSignatureVersion, AntivirusSignatureLastUpdated
Get-MpPreference | Format-List MAPSReporting, CloudBlockLevel, SubmitSamplesConsent, DisableArchiveScanning
& $mp -ValidateMapsConnection
if ($LASTEXITCODE -ne 0) { Write-Host "::warning::Sem conexao com a nuvem do Defender: a verificacao usou so as definicoes locais." }

$dir = Join-Path $env:RUNNER_TEMP ("scan-" + [guid]::NewGuid())
New-Item -ItemType Directory "$dir\control", "$dir\setup" | Out-Null
[IO.File]::WriteAllText("$dir\control\eicar.com", ('X5O!P%@AP[4\PZX54(P^)7CC)7}' + '$EICAR-STANDARD-' + 'ANTIVIRUS-TEST-FILE!$H+H*'))
& $mp -Scan -ScanType 3 -File "$dir\control" -DisableRemediation
if ($LASTEXITCODE -ne 2) { Write-Host "::error::O antivirus nao detectou o arquivo de teste: resultado sem valor."; exit 1 }

function Expand-Into([string]$file, [string]$to) {
  7z x -y "-o$to" $file | Out-Null
  if ($LASTEXITCODE -ne 0) { Write-Host "::error::Nao foi possivel abrir $file."; exit 1 }
}
Copy-Item $Setup "$dir\setup"
if ($Setup -like "*.zip" -or $Setup -like "*.msix") { Expand-Into $Setup "$dir\setup\zip" }
foreach ($exe in Get-ChildItem "$dir\setup" -Recurse -Filter "*-setup.exe") { Expand-Into $exe.FullName "$($exe.DirectoryName)\inside" }
$files = Get-ChildItem "$dir\setup" -Recurse -File
if (-not $files) { Write-Host "::error::Nada para verificar."; exit 1 }
$files | Where-Object { $_.Extension -in ".zip", ".exe", ".msix" } | ForEach-Object { Set-Content -Path $_.FullName -Stream Zone.Identifier -Value "[ZoneTransfer]`r`nZoneId=3" }
$files | Get-FileHash | ForEach-Object { "$($_.Hash)  $($_.Path.Substring($dir.Length))" }
& $mp -Scan -ScanType 3 -File "$dir\setup" -DisableRemediation
if ($LASTEXITCODE -ne 0) { Write-Host "::error::O antivirus encontrou algo no instalador."; exit 1 }
Write-Host "Defender: nada encontrado no instalador."
exit 0
