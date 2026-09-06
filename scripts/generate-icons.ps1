Add-Type -AssemblyName System.Drawing
function New-FitBuddyIcon([int]$Size,[string]$Path) {
  $bitmap = New-Object System.Drawing.Bitmap $Size,$Size
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#101315'))
  $accent = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#caff63'))
  $scale = $Size / 512
  $mainFont = New-Object System.Drawing.Font('Arial',[float](250*$scale),[System.Drawing.FontStyle]::Bold,[System.Drawing.GraphicsUnit]::Pixel)
  $subFont = New-Object System.Drawing.Font('Arial',[float](125*$scale),[System.Drawing.FontStyle]::Bold,[System.Drawing.GraphicsUnit]::Pixel)
  $graphics.DrawString('F',$mainFont,$accent,[float](102*$scale),[float](70*$scale))
  $graphics.DrawString('b',$subFont,$accent,[float](312*$scale),[float](190*$scale))
  $bitmap.Save($Path,[System.Drawing.Imaging.ImageFormat]::Png)
  $mainFont.Dispose(); $subFont.Dispose(); $accent.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}
New-Item -ItemType Directory -Force (Join-Path $PSScriptRoot '..\public\icons') | Out-Null
New-FitBuddyIcon 192 (Join-Path $PSScriptRoot '..\public\icons\icon-192.png')
New-FitBuddyIcon 512 (Join-Path $PSScriptRoot '..\public\icons\icon-512.png')
New-FitBuddyIcon 512 (Join-Path $PSScriptRoot '..\public\icons\icon-maskable-512.png')
New-FitBuddyIcon 180 (Join-Path $PSScriptRoot '..\public\icons\apple-touch-icon.png')
