Add-Type -AssemblyName System.Drawing
function New-FitBuddyIcon([int]$Size,[string]$Path) {
  $bitmap = New-Object System.Drawing.Bitmap $Size,$Size
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#101315'))
  $accent = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#caff63'))
  $scale = $Size / 512
  $graphics.FillRectangle($accent,[int](88*$scale),[int](194*$scale),[int](48*$scale),[int](124*$scale))
  $graphics.FillRectangle($accent,[int](376*$scale),[int](194*$scale),[int](48*$scale),[int](124*$scale))
  $graphics.FillRectangle($accent,[int](48*$scale),[int](220*$scale),[int](40*$scale),[int](72*$scale))
  $graphics.FillRectangle($accent,[int](424*$scale),[int](220*$scale),[int](40*$scale),[int](72*$scale))
  $graphics.FillRectangle($accent,[int](136*$scale),[int](240*$scale),[int](240*$scale),[int](32*$scale))
  $bitmap.Save($Path,[System.Drawing.Imaging.ImageFormat]::Png)
  $accent.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
New-Item -ItemType Directory -Force (Join-Path $PSScriptRoot '..\public\icons') | Out-Null
New-FitBuddyIcon 192 (Join-Path $PSScriptRoot '..\public\icons\icon-192.png')
New-FitBuddyIcon 512 (Join-Path $PSScriptRoot '..\public\icons\icon-512.png')
New-FitBuddyIcon 512 (Join-Path $PSScriptRoot '..\public\icons\icon-maskable-512.png')
New-FitBuddyIcon 180 (Join-Path $PSScriptRoot '..\public\icons\apple-touch-icon.png')
