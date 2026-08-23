Add-Type -AssemblyName System.Drawing

$sourcePath = Join-Path $PSScriptRoot '..\exercise-packs\common-gym-exercises.source.json'
$outputDirectory = Join-Path $PSScriptRoot '..\public\exercise-packs'
$iconDirectory = Join-Path $PSScriptRoot '..\exercise-packs\generated-icons'
$curatedDirectory = Join-Path $PSScriptRoot '..\exercise-packs\images'
$source = Get-Content -Raw -LiteralPath $sourcePath | ConvertFrom-Json
New-Item -ItemType Directory -Force -Path $iconDirectory | Out-Null

$categoryColors = @{
  legs = '#e39b52'; chest = '#dc6f71'; back = '#62a6d8'; shoulders = '#a783d8'; arms = '#d6bd56'; core = '#68b58a'
}

function New-Pen([string]$color, [float]$width) {
  $pen = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml($color), $width)
  $pen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
  $pen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
  return $pen
}

function Draw-CategoryGlyph($graphics, [string]$category) {
  $line = New-Pen '#f7faf5' 16
  $soft = New-Pen '#101315' 10
  try {
    switch ($category) {
      'legs' {
        $graphics.DrawEllipse($line, 142, 58, 36, 36)
        $graphics.DrawLine($line, 160, 98, 160, 174)
        $graphics.DrawLine($line, 160, 126, 112, 158)
        $graphics.DrawLine($line, 160, 126, 208, 158)
        $graphics.DrawLine($line, 160, 174, 112, 218)
        $graphics.DrawLine($line, 112, 218, 76, 218)
        $graphics.DrawLine($line, 160, 174, 214, 218)
        $graphics.DrawLine($line, 214, 218, 252, 218)
      }
      'chest' {
        $graphics.DrawLine($line, 70, 116, 250, 116)
        $graphics.DrawLine($line, 96, 92, 96, 140)
        $graphics.DrawLine($line, 224, 92, 224, 140)
        $graphics.DrawLine($line, 108, 204, 230, 204)
        $graphics.DrawLine($line, 134, 204, 134, 244)
        $graphics.DrawEllipse($line, 76, 170, 34, 34)
        $graphics.DrawLine($line, 110, 187, 194, 187)
        $graphics.DrawLine($line, 142, 184, 118, 126)
        $graphics.DrawLine($line, 166, 184, 198, 126)
      }
      'back' {
        $graphics.DrawLine($line, 72, 72, 248, 72)
        $graphics.DrawEllipse($line, 142, 98, 36, 36)
        $graphics.DrawLine($line, 160, 138, 160, 214)
        $graphics.DrawLine($line, 160, 150, 104, 88)
        $graphics.DrawLine($line, 160, 150, 216, 88)
        $graphics.DrawLine($line, 160, 214, 126, 252)
        $graphics.DrawLine($line, 160, 214, 194, 252)
      }
      'shoulders' {
        $graphics.DrawEllipse($line, 142, 96, 36, 36)
        $graphics.DrawLine($line, 160, 136, 160, 216)
        $graphics.DrawLine($line, 160, 150, 112, 104)
        $graphics.DrawLine($line, 112, 104, 112, 58)
        $graphics.DrawLine($line, 160, 150, 208, 104)
        $graphics.DrawLine($line, 208, 104, 208, 58)
        $graphics.DrawLine($line, 88, 58, 136, 58)
        $graphics.DrawLine($line, 184, 58, 232, 58)
        $graphics.DrawLine($line, 160, 216, 128, 260)
        $graphics.DrawLine($line, 160, 216, 192, 260)
      }
      'arms' {
        $graphics.DrawEllipse($line, 142, 62, 36, 36)
        $graphics.DrawLine($line, 160, 102, 160, 206)
        $graphics.DrawLine($line, 160, 126, 112, 154)
        $graphics.DrawLine($line, 112, 154, 138, 190)
        $graphics.DrawLine($line, 160, 126, 208, 154)
        $graphics.DrawLine($line, 208, 154, 182, 190)
        $graphics.DrawLine($line, 118, 192, 202, 192)
        $graphics.DrawLine($line, 160, 206, 130, 252)
        $graphics.DrawLine($line, 160, 206, 190, 252)
      }
      default {
        $graphics.DrawEllipse($line, 64, 142, 36, 36)
        $graphics.DrawLine($line, 102, 160, 220, 184)
        $graphics.DrawLine($line, 138, 168, 116, 220)
        $graphics.DrawLine($line, 220, 184, 264, 222)
        $graphics.DrawLine($line, 220, 184, 244, 234)
        $graphics.DrawLine($line, 80, 196, 128, 196)
      }
    }
  } finally {
    $line.Dispose()
    $soft.Dispose()
  }
}

function New-ExerciseIcon($exercise, [string]$path) {
  $bitmap = [System.Drawing.Bitmap]::new(320, 320)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $background = [System.Drawing.ColorTranslator]::FromHtml('#101315')
  $categoryColor = [System.Drawing.ColorTranslator]::FromHtml($categoryColors[$exercise.category])
  $graphics.Clear($background)
  $categoryBrush = [System.Drawing.SolidBrush]::new($categoryColor)
  $graphics.FillEllipse($categoryBrush, -92, -96, 330, 330)
  Draw-CategoryGlyph $graphics $exercise.category
  $labelBrush = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#101315'))
  $labelBackground = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#caff63'))
  $labelFont = [System.Drawing.Font]::new('Arial', 24, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $graphics.FillEllipse($labelBackground, 236, 22, 62, 62)
  $format = [System.Drawing.StringFormat]::new()
  $format.Alignment = [System.Drawing.StringAlignment]::Center
  $format.LineAlignment = [System.Drawing.StringAlignment]::Center
  $graphics.DrawString([string]$exercise.icon, $labelFont, $labelBrush, [System.Drawing.RectangleF]::new(236, 22, 62, 62), $format)
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $format.Dispose(); $labelFont.Dispose(); $labelBackground.Dispose(); $labelBrush.Dispose(); $categoryBrush.Dispose(); $graphics.Dispose(); $bitmap.Dispose()
}

function Copy-CuratedExerciseImage($exercise, [string]$path) {
  $sourceImagePath = Join-Path $curatedDirectory ($exercise.slug + '.png')
  if (-not (Test-Path -LiteralPath $sourceImagePath)) { throw "Missing curated exercise image: $sourceImagePath" }
  $sourceImage = [System.Drawing.Image]::FromFile($sourceImagePath)
  $bitmap = [System.Drawing.Bitmap]::new(320, 320)
  $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
  $graphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#7f8b94'))
  $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $graphics.DrawImage($sourceImage, 0, 0, 320, 320)
  $bitmap.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose(); $bitmap.Dispose(); $sourceImage.Dispose()
}

$exercises = @()
foreach ($exercise in $source.exercises) {
  $iconPath = Join-Path $iconDirectory ($exercise.slug + '.png')
  Copy-CuratedExerciseImage $exercise $iconPath
  $bytes = [System.IO.File]::ReadAllBytes($iconPath)
  $sets = @()
  for ($position = 0; $position -lt [int]$exercise.sets; $position++) {
    $sets += [ordered]@{
      position = $position
      weightKg = $null
      reps = if ($exercise.trackingMode -eq 'reps') { [int]$exercise.reps } else { $null }
      durationSeconds = if ($exercise.trackingMode -eq 'duration') { [int]$exercise.durationSeconds } else { $null }
    }
  }
  $exercises += [ordered]@{
    name = $exercise.name
    description = $exercise.description
    trackingMode = $exercise.trackingMode
    defaultSets = $sets
    imageDataUrl = 'data:image/png;base64,' + [Convert]::ToBase64String($bytes)
  }
}

$pack = [ordered]@{
  format = 'fitbuddy-exercise-pack'
  schemaVersion = 1
  name = $source.name
  exercises = $exercises
}
$packPath = Join-Path $outputDirectory 'common-gym-exercises.json'
[System.IO.File]::WriteAllText($packPath, (($pack | ConvertTo-Json -Depth 8) + "`n"), [System.Text.UTF8Encoding]::new($false))
Write-Output "Generated $($exercises.Count) exercise icons and $packPath"
