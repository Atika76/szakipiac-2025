param(
  [string]$PGliteModule=$env:SP360_PGLITE_MODULE,
  [string]$PlaywrightModule=$env:SP360_PLAYWRIGHT_MODULE,
  [string]$OutputDirectory
)
$ErrorActionPreference='Stop'
if(-not $PGliteModule -or -not $PlaywrightModule){throw 'Add meg a már telepített PGlite és Playwright modul elérési útját; a teszt nem telepít csomagot.'}
$repoRoot=Split-Path $PSScriptRoot -Parent
if(-not $OutputDirectory){$OutputDirectory=Join-Path $PSScriptRoot ('local-results\'+(Get-Date -Format 'yyyyMMdd-HHmmss'))}
New-Item -ItemType Directory -Path $OutputDirectory -Force | Out-Null
$env:SP360_PGLITE_MODULE=$PGliteModule
$env:SP360_PLAYWRIGHT_MODULE=$PlaywrightModule
$env:SP360_TEST_OUTPUT=$OutputDirectory
function Invoke-Check([string]$Name,[string[]]$Arguments){
  & node @Arguments 2>&1 | Tee-Object -FilePath (Join-Path $OutputDirectory ($Name+'.log'))
  if($LASTEXITCODE -ne 0){throw ('Sikertelen ellenőrzés: '+$Name)}
}
Push-Location $repoRoot
try{
  Invoke-Check 'node' @('--test','tests/*.test.cjs')
  Invoke-Check 'postgres' @('tests/platform-postgres.cjs')
  Invoke-Check 'build' @('tests/platform-build.cjs')
  $buildLine=Get-Content (Join-Path $OutputDirectory 'build.log') | Select-Object -Last 1
  $env:SP360_TEST_SITE=($buildLine | ConvertFrom-Json).output
  Invoke-Check 'browser' @('tests/platform-browser.cjs')
  Invoke-Check 'userflows' @('tests/platform-userflows.cjs')
  'Minden helyi ellenőrzés sikeres. Éles adatkapcsolat és valódi fizetés nem történt.'
}finally{Pop-Location}
