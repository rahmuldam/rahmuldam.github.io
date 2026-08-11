# preview.ps1 â€” Jalankan Quarto Preview Bersih untuk rahmuldam.github.io
# Cara pakai: klik kanan -> "Run with PowerShell"
#             atau ketik di terminal: .\preview.ps1

$port = 4411
$projectRoot = $PSScriptRoot

Write-Host ""
Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  rahmuldam.github.io â€” Preview Launcher" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# Langkah 1: Hentikan semua proses quarto/deno yang sedang berjalan
Write-Host "[1/3] Menghentikan proses quarto/deno yang sedang berjalan..." -ForegroundColor Yellow
$proses = Get-Process | Where-Object { $_.Name -match "quarto|deno" }
if ($proses) {
    $proses | Stop-Process -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    Write-Host "      Selesai." -ForegroundColor Green
} else {
    Write-Host "      Tidak ada proses yang perlu dihentikan." -ForegroundColor Gray
}

# Langkah 2: Hapus folder site_libs lama yang sering terkunci
$siteLibsPath = Join-Path $projectRoot "site_libs"
Write-Host "[2/3] Membersihkan folder site_libs lama..." -ForegroundColor Yellow
if (Test-Path $siteLibsPath) {
    Remove-Item $siteLibsPath -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path $siteLibsPath) {
        Write-Host "      PERINGATAN: Tidak bisa menghapus site_libs. Coba tutup File Explorer atau VS Code dulu." -ForegroundColor Red
    } else {
        Write-Host "      Selesai." -ForegroundColor Green
    }
} else {
    Write-Host "      Tidak ada site_libs lama." -ForegroundColor Gray
}

# Langkah 3: Jalankan Quarto Preview
Write-Host "[3/3] Memulai Quarto Preview di port $port..." -ForegroundColor Yellow
Write-Host ""
Write-Host "  Buka peramban dan akses: http://localhost:$port/" -ForegroundColor Cyan
Write-Host "  Tekan Ctrl+C untuk menghentikan." -ForegroundColor Gray
Write-Host ""

Set-Location $projectRoot
quarto preview --no-browser --port $port --render none
