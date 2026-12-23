# Passa o Microsoft Defender, com as definicoes do dia, em um instalador e em tudo o que ha dentro dele.
# Falha se achar algo, ou se o antivirus nao estiver funcionando (testado com o arquivo EICAR, inofensivo).
# pwsh scripts/defender.ps1 <instalador.exe>
param([Parameter(Mandatory)][string]$Setup)
$mp = Get-ChildItem "$env:ProgramData\Microsoft\Windows Defender\Platform\*\MpCmdRun.exe" -ErrorAction SilentlyContinue | Sort-Object FullName | Select-Object -Last 1 -ExpandProperty FullName
if (-not $mp) { $mp = "$env:ProgramFiles\Windows Defender\MpCmdRun.exe" }
& $mp -SignatureUpdate
Get-MpComputerStatus | Format-List AntivirusEnabled, AMEngineVersion, AntivirusSignatureVersion, AntivirusSignatureLastUpdated

$dir = Join-Path $env:RUNNER_TEMP ("scan-" + [guid]::NewGuid())
New-Item -ItemType Directory "$dir\control", "$dir\setup" | Out-Null
[IO.File]::WriteAllText("$dir\control\eicar.com", ('X5O!P%@AP[4\PZX54(P^)7CC)7}' + '$EICAR-STANDARD-' + 'ANTIVIRUS-TEST-FILE!$H+H*'))
& $mp -Scan -ScanType 3 -File "$dir\control" -DisableRemediation
if ($LASTEXITCODE -ne 2) { Write-Host "::error::O antivirus nao detectou o arquivo de teste: resultado sem valor."; exit 1 }

Copy-Item $Setup "$dir\setup"
7z x -y "-o$dir\setup\inside" $Setup | Out-Null
if ($LASTEXITCODE -ne 0) { Write-Host "::error::Nao foi possivel abrir o instalador."; exit 1 }
Get-ChildItem "$dir\setup" -Recurse -File | Get-FileHash | ForEach-Object { "$($_.Hash)  $($_.Path.Substring($dir.Length))" }
& $mp -Scan -ScanType 3 -File "$dir\setup" -DisableRemediation
if ($LASTEXITCODE -ne 0) { Write-Host "::error::O antivirus encontrou algo no instalador."; exit 1 }
Write-Host "Defender: nada encontrado no instalador."
exit 0
