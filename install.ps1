# Desktop Tarantula Windows 설치 (PowerShell 한 줄용):
#   irm https://raw.githubusercontent.com/Bu-Du-Dak/desktop-tarantula/main/install.ps1 | iex
# 하는 일: 최신 설치 파일을 GitHub 릴리스에서 받아 → 파일이 맞는지 확인(sha512) → 조용히 설치(내 계정, 관리자 권한 없이) → 실행.
# PowerShell로 받은 파일은 "인터넷에서 받음" 표시가 없어 SmartScreen("Windows의 PC 보호") 창이 뜨지 않는다.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue' # Windows PowerShell 5.1은 진행 막대를 그리느라 내려받기가 아주 느려진다
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$base = 'https://github.com/Bu-Du-Dak/desktop-tarantula/releases/latest/download'
Write-Host 'Desktop Tarantula: installing...'
$yml = (Invoke-WebRequest -UseBasicParsing "$base/latest.yml").Content
if ($yml -is [byte[]]) { $yml = [Text.Encoding]::UTF8.GetString($yml) }
$file = [regex]::Match($yml, '(?m)^path:\s*(\S+)').Groups[1].Value
$sha = [regex]::Match($yml, '(?m)^sha512:\s*(\S+)').Groups[1].Value
if (-not $file -or -not $sha) { throw 'Could not read the latest version info. Please try again later.' }

$exe = Join-Path $env:TEMP $file
Write-Host "Downloading $file ..."
Invoke-WebRequest -UseBasicParsing "$base/$file" -OutFile $exe
$sha512 = [Security.Cryptography.SHA512]::Create()
$stream = [IO.File]::OpenRead($exe)
try { $got = [Convert]::ToBase64String($sha512.ComputeHash($stream)) } finally { $stream.Close() }
if ($got -ne $sha) { Remove-Item $exe; throw 'Downloaded file is corrupted (checksum mismatch). Nothing was installed.' }

# /S 조용히 설치, --force-run 설치 뒤 실행. 켜져 있던 앱은 설치 프로그램이 닫는다 (키우던 거미 데이터는 그대로)
Start-Process $exe -ArgumentList '/S', '--force-run' -Wait
Remove-Item $exe -ErrorAction SilentlyContinue
Write-Host 'Done! Look for the spider icon at the bottom right of the taskbar.'
