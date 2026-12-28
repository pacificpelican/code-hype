[CmdletBinding()]
param(
  [string]$Destination = (Join-Path $HOME '.openclaw\workspace\skills\codehype')
)

$ErrorActionPreference = 'Stop'

$repositoryRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$source = Join-Path $repositoryRoot 'openclaw\skills\codehype'

if (-not (Test-Path -LiteralPath (Join-Path $source 'SKILL.md') -PathType Leaf)) {
  throw "CodeHype OpenClaw skill source was not found at $source"
}

New-Item -ItemType Directory -Path $Destination -Force | Out-Null
Copy-Item -LiteralPath (Join-Path $source 'SKILL.md') -Destination $Destination -Force
Copy-Item -LiteralPath (Join-Path $source 'start-codehype.ps1') -Destination $Destination -Force
Set-Content -LiteralPath (Join-Path $Destination 'codehype-root.txt') -Value $repositoryRoot -Encoding UTF8

Write-Output "Installed the CodeHype skill at $Destination"
