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
$resolvedDestination = (Resolve-Path -LiteralPath $Destination).Path
$skill = [System.IO.File]::ReadAllText((Join-Path $source 'SKILL.md'))
$skill = $skill.Replace('<skill-directory>', $resolvedDestination.TrimEnd('\'))
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $resolvedDestination 'SKILL.md'), $skill, $utf8NoBom)
Copy-Item -LiteralPath (Join-Path $source 'start-codehype.ps1') -Destination $Destination -Force
[System.IO.File]::WriteAllText((Join-Path $Destination 'codehype-root.txt'), $repositoryRoot, $utf8NoBom)

Write-Output "Installed the CodeHype skill at $Destination"
