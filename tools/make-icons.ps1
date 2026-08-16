# Generates the extension icons: a YouTube-red rounded square with a white hourglass.
# Run from anywhere:  powershell -ExecutionPolicy Bypass -File tools\make-icons.ps1
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path (Split-Path -Parent $PSScriptRoot) 'icons'
if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir | Out-Null }

function New-Icon([int]$size, [string]$path) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.Clear([System.Drawing.Color]::Transparent)

  # rounded-square plate
  $r = [Math]::Max(2, [int]($size * 0.22))
  $path2 = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path2.AddArc(0, 0, $d, $d, 180, 90)
  $path2.AddArc($size - $d, 0, $d, $d, 270, 90)
  $path2.AddArc($size - $d, $size - $d, $d, $d, 0, 90)
  $path2.AddArc(0, $size - $d, $d, $d, 90, 90)
  $path2.CloseFigure()
  $red = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(230, 0, 35))
  $g.FillPath($red, $path2)

  # hourglass
  $white = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
  $pt = { param($x, $y) New-Object System.Drawing.PointF (($x * $size), ($y * $size)) }
  $top = @((& $pt 0.28 0.26), (& $pt 0.72 0.26), (& $pt 0.50 0.50))
  $bot = @((& $pt 0.50 0.50), (& $pt 0.72 0.74), (& $pt 0.28 0.74))
  $g.FillPolygon($white, [System.Drawing.PointF[]]$top)
  $g.FillPolygon($white, [System.Drawing.PointF[]]$bot)

  # cap bars
  $capH = [Math]::Max(1.0, $size * 0.06)
  $g.FillRectangle($white, ($size * 0.25), ($size * 0.21), ($size * 0.50), $capH)
  $g.FillRectangle($white, ($size * 0.25), ($size * 0.79 - $capH), ($size * 0.50), $capH)

  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose(); $red.Dispose(); $white.Dispose(); $path2.Dispose()
  Write-Output "wrote $path"
}

foreach ($s in 16, 32, 48, 128) { New-Icon $s (Join-Path $outDir "icon$s.png") }
