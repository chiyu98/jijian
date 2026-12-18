Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$vibe = 'D:\AI work\Qoder\vibe_images'
$assets = Join-Path $root 'assets'
$icons = Join-Path $assets 'icons'
New-Item -ItemType Directory -Force -Path $icons | Out-Null

function Resize-Png($src, $dst, $size) {
  $img = [System.Drawing.Image]::FromFile($src)
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($img, 0, 0, $size, $size)
  $g.Dispose(); $img.Dispose()
  $bmp.Save($dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  Write-Output ("icon -> " + $dst + " " + $size)
}

$iconSrc = Join-Path $assets 'icon-1024.png'
Resize-Png $iconSrc (Join-Path $icons 'icon-512.png') 512
Resize-Png $iconSrc (Join-Path $icons 'icon-192.png') 192
Resize-Png $iconSrc (Join-Path $icons 'icon-180.png') 180
Resize-Png $iconSrc (Join-Path $icons 'icon-64.png') 64
Resize-Png $iconSrc (Join-Path $icons 'icon-32.png') 32

$jpegCodec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }

function Crop-ToCard($src, $dst) {
  # 768x1024 source -> crop to 5:7 (703x984, top-anchored, removes bottom watermark) -> 500x700 JPEG
  $img = [System.Drawing.Image]::FromFile($src)
  $cropW = 703; $cropH = 984; $cropX = 32; $cropY = 0
  $outW = 500; $outH = 700
  $bmp = New-Object System.Drawing.Bitmap($outW, $outH, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $srcRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $cropW, $cropH)
  $dstRect = New-Object System.Drawing.Rectangle(0, 0, $outW, $outH)
  $g.DrawImage($img, $dstRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose(); $img.Dispose()
  $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]88)
  $bmp.Save($dst, $jpegCodec, $ep)
  $bmp.Dispose()
  Write-Output ("card -> " + $dst)
}

$map = @{
  'jijian-card-back_1797596510932_478712f6.png'            = 'card-back.jpg'
  'jijian-card-front-starnight_1797596525713_b83c6959.png'  = 'card-front-1.jpg'
  'jijian-card-front-blossom_1797596544301_07c513b0.png'    = 'card-front-2.jpg'
  'jijian-card-front-moontide_1797596558165_0e95a14e.png'   = 'card-front-3.jpg'
  'jijian-card-front-goldbough_1797596572295_dd39e67d.png'  = 'card-front-4.jpg'
}
foreach ($k in $map.Keys) {
  Crop-ToCard (Join-Path $vibe $k) (Join-Path $assets $map[$k])
}
Get-ChildItem $assets -Recurse -File | Select-Object FullName, Length | Format-Table -AutoSize
