[CmdletBinding()]
param(
  [string]$ProjectPath,
  [string]$AppRoot,
  [int]$Port = 8000,
  [switch]$OpenBrowser
)

$ErrorActionPreference = 'Stop'

function Test-CodeHypeServer {
  param([string]$Url)

  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    return $response.StatusCode -eq 200 -and $response.Content -match '<title>CodeHype'
  } catch {
    return $false
  }
}

$skillRoot = $PSScriptRoot
$configuredRoot = Join-Path $skillRoot 'codehype-root.txt'

if (-not $AppRoot -and (Test-Path -LiteralPath $configuredRoot -PathType Leaf)) {
  $AppRoot = (Get-Content -LiteralPath $configuredRoot -Raw).Trim()
}

if (-not $AppRoot) {
  $repositoryCandidate = [System.IO.Path]::GetFullPath((Join-Path $skillRoot '..\..\..'))
  if (Test-Path -LiteralPath (Join-Path $repositoryCandidate 'router.php') -PathType Leaf) {
    $AppRoot = $repositoryCandidate
  }
}

if (-not $AppRoot) {
  throw 'CodeHype root was not configured. Pass -AppRoot or install this skill with scripts\install-openclaw-skill.ps1.'
}

$AppRoot = (Resolve-Path -LiteralPath $AppRoot).Path
if (-not (Test-Path -LiteralPath (Join-Path $AppRoot 'router.php') -PathType Leaf)) {
  throw "The configured CodeHype root is invalid: $AppRoot"
}

if ($ProjectPath) {
  $ProjectPath = (Resolve-Path -LiteralPath $ProjectPath).Path
  if (-not (Test-Path -LiteralPath $ProjectPath -PathType Container)) {
    throw "The project path is not a directory: $ProjectPath"
  }
}

if ($Port -lt 1 -or $Port -gt 65535) {
  throw "Invalid port: $Port"
}

$php = Get-Command php -ErrorAction SilentlyContinue
if (-not $php) {
  throw 'PHP is required to run CodeHype. Install PHP and ensure php.exe is on PATH.'
}

$url = "http://127.0.0.1:$Port/"
$started = $false
$serverPid = $null

if (-not (Test-CodeHypeServer -Url $url)) {
  $process = Start-Process `
    -FilePath $php.Source `
    -ArgumentList @('-S', "127.0.0.1:$Port", 'router.php') `
    -WorkingDirectory $AppRoot `
    -WindowStyle Hidden `
    -PassThru
  $serverPid = $process.Id
  $started = $true

  $deadline = [DateTime]::UtcNow.AddSeconds(10)
  while ([DateTime]::UtcNow -lt $deadline) {
    if (Test-CodeHypeServer -Url $url) {
      break
    }
    Start-Sleep -Milliseconds 200
  }

  if (-not (Test-CodeHypeServer -Url $url)) {
    Stop-Process -Id $process.Id -ErrorAction SilentlyContinue
    throw "CodeHype did not become ready at $url. The requested port may already be owned by another application."
  }
}

if ($OpenBrowser) {
  Start-Process $url
}

[PSCustomObject]@{
  url = $url
  projectPath = $ProjectPath
  appRoot = $AppRoot
  started = $started
  serverPid = $serverPid
}
