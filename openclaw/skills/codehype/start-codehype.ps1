[CmdletBinding()]
param(
  [string]$ProjectPath,
  [string]$FilePath,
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

if ($FilePath) {
  if (-not $ProjectPath) {
    throw 'A project path is required when a file path is provided.'
  }
  $resolvedFile = (Resolve-Path -LiteralPath $FilePath).Path
  if (-not (Test-Path -LiteralPath $resolvedFile -PathType Leaf)) {
    throw "The requested file does not exist: $resolvedFile"
  }
  $projectUri = [Uri]($ProjectPath.TrimEnd('\') + '\')
  $fileUri = [Uri]$resolvedFile
  if (-not $projectUri.IsBaseOf($fileUri)) {
    throw "The requested file is outside the project: $resolvedFile"
  }
  $FilePath = [Uri]::UnescapeDataString($projectUri.MakeRelativeUri($fileUri).ToString()).Replace('/', '\')
  if ($FilePath.StartsWith('..') -or [System.IO.Path]::IsPathRooted($FilePath)) {
    throw "The requested file is outside the project: $resolvedFile"
  }
  $FilePath = $FilePath.Replace('\', '/')
}

if ($Port -lt 1 -or $Port -gt 65535) {
  throw "Invalid port: $Port"
}

$php = Get-Command php -ErrorAction SilentlyContinue
if (-not $php) {
  throw 'PHP is required to run CodeHype. Install PHP and ensure php.exe is on PATH.'
}

$url = "http://127.0.0.1:$Port/"
$launchUrl = $url
if ($ProjectPath) {
  $query = "project=$([Uri]::EscapeDataString($ProjectPath))"
  if ($FilePath) {
    $query += "&file=$([Uri]::EscapeDataString($FilePath))"
  }
  $launchUrl += "?$query"
}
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
  Start-Process $launchUrl
}

[PSCustomObject]@{
  url = $launchUrl
  projectPath = $ProjectPath
  filePath = $FilePath
  appRoot = $AppRoot
  started = $started
  serverPid = $serverPid
}
