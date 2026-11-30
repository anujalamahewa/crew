# Updates the crew plugin (https://github.com/anujalamahewa/crew) for this
# project to its latest version, or installs it if it's missing.
#
#   npm run update:crew
#   (or: powershell -ExecutionPolicy Bypass -File scripts/repo/update-crew.ps1)
#
# Uses `claude` from PATH, else the copy bundled with the VS Code extension.
# Restart Claude Code (or reload the VS Code window) afterwards to apply it.
# Shared baseline from crew's templates: don't edit per project.

$ErrorActionPreference = "Stop"
Set-Location (Split-Path (Split-Path $PSScriptRoot -Parent) -Parent)

$claude = (Get-Command claude -ErrorAction SilentlyContinue).Source
if (-not $claude) {
  # Newest version first: old extension folders can linger after an update.
  $claude = Get-ChildItem "$env:USERPROFILE\.vscode\extensions" -Directory -Filter "anthropic.claude-code-*" -ErrorAction SilentlyContinue |
    Sort-Object { [version]($_.Name -replace '^anthropic\.claude-code-([\d.]+).*$', '$1') } -Descending |
    ForEach-Object { Join-Path $_.FullName "resources\native-binary\claude.exe" } |
    Where-Object { Test-Path $_ } |
    Select-Object -First 1
}
if (-not $claude) {
  throw "Can't find claude: not on PATH and no Claude Code VS Code extension."
}
Write-Host "Using $claude"

& $claude plugin marketplace update crew-marketplace
if ($LASTEXITCODE -ne 0) { throw "Marketplace update failed." }

$installed = Get-Content "$env:USERPROFILE\.claude\plugins\installed_plugins.json" -Raw -ErrorAction SilentlyContinue |
  ConvertFrom-Json
$here = (Get-Location).Path
$entry = $installed.plugins.'crew@crew-marketplace' |
  Where-Object { $_.projectPath -and ($_.projectPath.TrimEnd('\') -ieq $here.TrimEnd('\')) }

if ($entry) {
  & $claude plugin update crew@crew-marketplace --scope project
} else {
  & $claude plugin install crew@crew-marketplace --scope project
}
if ($LASTEXITCODE -ne 0) { throw "Plugin update failed." }

# Copy crew's shared files (e2e/, scripts/, src/styles/...) over this
# project's copies wherever they differ, and add new ones (the check-crew hook
# lists them).
node .claude/hooks/check-crew.mjs --sync
if ($LASTEXITCODE -ne 0) { throw "Copying crew's templates failed." }

# A fresh install can rewrite .claude/settings.json (often only reordering
# keys): check `git diff` and discard it if nothing real changed.
git diff --quiet -- .claude/settings.json
if ($LASTEXITCODE -ne 0) {
  Write-Warning ".claude/settings.json changed; check it with: git diff .claude/settings.json"
}

Write-Host "Done. Restart Claude Code (or reload the VS Code window) to apply it."
# git diff --quiet leaves a non-zero exit code even when all went well.
exit 0
