# Monta o pacote da Microsoft Store (MSIX) com o garimpo.exe já compilado:
#   npx tauri build --no-bundle -- --locked
#   pwsh loja/empacotar.ps1
# Sai sem assinatura: é a Microsoft que assina o que vai para a Store.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot
$sdk = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\makeappx.exe" | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1
if (-not $sdk) { throw "Falta o Windows SDK (makeappx.exe)." }
$tools = $sdk.DirectoryName

$version = (Get-Content "$root\src-tauri\tauri.conf.json" -Raw | ConvertFrom-Json).version
$out = "$root\src-tauri\target\loja"
Remove-Item $out -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory "$out\pacote" | Out-Null
Copy-Item "$root\src-tauri\target\release\garimpo.exe" "$out\pacote"
Copy-Item "$PSScriptRoot\Assets" "$out\pacote\Assets" -Recurse
Copy-Item "$root\LICENSE", "$root\CREDITOS.md" "$out\pacote"

# O último número da versão é reservado para a Store: sempre 0.
$fields = @{ version = "$version.0" }
(Get-Content "$PSScriptRoot\identidade.json" -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $fields[$_.Name] = $_.Value }
$manifest = Get-Content "$PSScriptRoot\AppxManifest.xml" -Raw
foreach ($name in $fields.Keys) { $manifest = $manifest.Replace("{$name}", [Security.SecurityElement]::Escape($fields[$name])) }
Set-Content "$out\pacote\AppxManifest.xml" $manifest -Encoding utf8

# O índice dos ícones: é ele que faz o Windows escolher o tamanho e a versão sem fundo.
& "$tools\makepri.exe" createconfig /cf "$out\pri.xml" /dq pt-BR /pv 10.0.0 /o | Out-Null
if ($LASTEXITCODE) { throw "makepri createconfig falhou." }
# Sem isto ele separaria os ícones por escala em pacotes que não existem.
$pri = [xml](Get-Content "$out\pri.xml" -Raw)
$packaging = $pri.SelectSingleNode("//packaging")
if ($packaging) { $packaging.ParentNode.RemoveChild($packaging) | Out-Null; $pri.Save("$out\pri.xml") }
& "$tools\makepri.exe" new /pr "$out\pacote" /cf "$out\pri.xml" /mn "$out\pacote\AppxManifest.xml" /of "$out\pacote\resources.pri" /o
if ($LASTEXITCODE) { throw "makepri new falhou." }
$msix = "$out\Garimpo_${version}_x64.msix"
& "$tools\makeappx.exe" pack /d "$out\pacote" /p $msix /o
if ($LASTEXITCODE) { throw "makeappx falhou." }
Write-Host "Pacote: $msix"
