# Instala o pacote da Store com uma assinatura de teste, abre o Garimpo e confere se ele se comporta como
# um programa da Store. Para uma máquina de teste: põe um certificado entre os confiáveis (e o tira no fim).
# pwsh loja/testar.ps1 <Garimpo.msix>
param([Parameter(Mandatory)][string]$Msix)
$ErrorActionPreference = "Stop"
$Msix = (Resolve-Path $Msix).Path
# Os comandos de pacotes são do Windows PowerShell.
Import-Module Appx -UseWindowsPowerShell -WarningAction SilentlyContinue
$identity = Get-Content "$PSScriptRoot\identidade.json" -Raw | ConvertFrom-Json
$sdk = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\10.*\x64\signtool.exe" | Sort-Object { [version]$_.Directory.Parent.Name } | Select-Object -Last 1

$signed = Join-Path ([IO.Path]::GetTempPath()) "garimpo-teste.msix"
Copy-Item $Msix $signed -Force
$cert = New-SelfSignedCertificate -Type CodeSigningCert -Subject $identity.publisher -CertStoreLocation Cert:\CurrentUser\My
$people = [Security.Cryptography.X509Certificates.X509Store]::new("TrustedPeople", "LocalMachine")
$people.Open("ReadWrite")
$people.Add([Security.Cryptography.X509Certificates.X509Certificate2]::new($cert.RawData))

# O que uma versão antiga, instalada antes, teria deixado.
$old = "$env:APPDATA\com.lazypoe2.cacador"
$made = -not (Test-Path $old)
if ($made) { New-Item -ItemType Directory $old | Out-Null; Set-Content "$old\settings.json" '{"language":"en"}' }

$failed = @()
function Check([string]$what, [bool]$ok) { Write-Host "$(if ($ok) { 'ok    ' } else { 'FALHOU' }) $what"; if (-not $ok) { $script:failed += $what } }
try {
  & $sdk.FullName sign /fd SHA256 /sha1 $cert.Thumbprint $signed
  if ($LASTEXITCODE) { throw "signtool falhou." }
  Add-AppxPackage $signed
  $package = Get-AppxPackage $identity.name
  Check "instalado" ([bool]$package)
  Start-Process "shell:AppsFolder\$($package.PackageFamilyName)!Garimpo"
  $data = "$env:LOCALAPPDATA\Packages\$($package.PackageFamilyName)"
  $log = $null
  foreach ($i in 1..40) {
    Start-Sleep 1
    $log = Get-ChildItem $data -Recurse -Filter garimpo.log -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($log -and (Get-Content $log.FullName -Raw) -match "started") { break }
  }
  Start-Sleep 8
  $text = if ($log) { Get-Content $log.FullName -Raw } else { "" }
  Write-Host "---- $($log.FullName)`n$text----"
  Check "aberto há alguns segundos, sem fechar" ([bool](Get-Process garimpo -ErrorAction SilentlyContinue))
  Check "sabe que veio da Store" ($text -match "started \(Store\)")
  if ($made) {
    $settings = Get-ChildItem $data -Recurse -Filter settings.json | Select-Object -First 1
    Check "trouxe as opções da versão antiga" ($settings -and (Get-Content $settings.FullName -Raw) -match '"language":\s*"en"')
  }
  Check "sem erros" (-not ($text -match "panicked|Crash"))
} finally {
  Get-Process garimpo -ErrorAction SilentlyContinue | Stop-Process -Force
  Get-AppxPackage $identity.name | Remove-AppxPackage
  $people.Certificates | Where-Object Thumbprint -eq $cert.Thumbprint | ForEach-Object { $people.Remove($_) }
  Remove-Item "Cert:\CurrentUser\My\$($cert.Thumbprint)", $signed -Force
  if ($made) { Remove-Item $old -Recurse -Force }
}
if ($failed) { throw "Falhou: $($failed -join '; ')" }
