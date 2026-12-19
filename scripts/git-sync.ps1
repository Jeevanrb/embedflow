param(
  [string]$Message = "chore: sync SecureBot updates ($(Get-Date -Format 'yyyy-MM-dd HH:mm'))"
)

$ErrorActionPreference = 'Stop'

if (-not (Test-Path .git)) {
  throw "Git repository is not initialized in this folder."
}

git add -A

$status = git status --porcelain
if (-not $status) {
  Write-Host "No changes to commit. Repository is already up to date." -ForegroundColor Green
  exit 0
}

git commit -m $Message

$remotes = git remote
if ($remotes -contains 'origin') {
  git push -u origin main
  Write-Host "Pushed changes to origin/main." -ForegroundColor Green
} else {
  Write-Host "Committed locally. Add your GitHub remote first: git remote add origin <YOUR_REPO_URL>" -ForegroundColor Yellow
}
