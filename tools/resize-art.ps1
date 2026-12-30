<#
.SYNOPSIS
  art-src/ 의 GPT 원본 그림을 게임용 크기로 줄여 public/img/ 에 넣고 manifest.json 을 만듭니다.
.DESCRIPTION
  Windows PowerShell 5.1 (System.Drawing). 설치할 것 없음.
  - bg-*.png  → 960×640 JPG (품질 82)
  - mon-*.png → 384×384 PNG (투명 유지)
  - w-*, m-*, i-*.png → 256×256 PNG (투명 유지)
  주문서에 없는 이름의 파일은 건너뜁니다.
  사용: powershell -ExecutionPolicy Bypass -File tools\resize-art.ps1
#>
Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$src  = Join-Path $root 'art-src'
$dst  = Join-Path $root 'public\img'
New-Item -ItemType Directory -Force $dst | Out-Null

$known = @('bg-meadow','bg-fog','bg-cave','bg-nest','bg-tower',
           'mon-meadow','mon-fog','mon-cave','mon-nest','mon-tower',
           'w-twig','w-iron','w-moon','w-crystal','w-ember','w-comet',
           'm-scrap','m-moondust','m-shard','m-cinder','m-cometbit',
           'i-luck','i-ward')

function Save-Resized($file, $w, $h, $outPath, $asJpeg) {
  $img = [System.Drawing.Image]::FromFile($file.FullName)
  try {
    # 비율 유지, 칸 안에 맞춤 (배경은 칸을 꽉 채우도록 잘라냄)
    if ($asJpeg) { $scale = [Math]::Max($w / $img.Width, $h / $img.Height) }
    else         { $scale = [Math]::Min($w / $img.Width, $h / $img.Height) }
    $nw = [int]($img.Width * $scale); $nh = [int]($img.Height * $scale)
    $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($img, [int](($w - $nw) / 2), [int](($h - $nh) / 2), $nw, $nh)
    $g.Dispose()
    if ($asJpeg) {
      $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
      $ep = New-Object System.Drawing.Imaging.EncoderParameters 1
      $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 82L
      $bmp.Save($outPath, $codec, $ep)
    } else {
      $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    $bmp.Dispose()
  } finally { $img.Dispose() }
}

$done = @()
foreach ($f in Get-ChildItem $src -File | Where-Object { $_.Extension -match '^\.(png|jpe?g|webp)$' }) {
  $key = [IO.Path]::GetFileNameWithoutExtension($f.Name).ToLower()
  if ($known -notcontains $key) { Write-Host "건너뜀(이름이 주문서에 없음): $($f.Name)"; continue }
  if ($key -like 'bg-*')      { $out = "$key.jpg"; Save-Resized $f 960 640 (Join-Path $dst $out) $true }
  elseif ($key -like 'mon-*') { $out = "$key.png"; Save-Resized $f 384 384 (Join-Path $dst $out) $false }
  else                        { $out = "$key.png"; Save-Resized $f 256 256 (Join-Path $dst $out) $false }
  $done += $out
  Write-Host ("완료: {0} → {1} ({2:N0} KB)" -f $f.Name, $out, ((Get-Item (Join-Path $dst $out)).Length / 1KB))
}

# manifest: public/img 에 실제로 있는 그림 전부
$files = Get-ChildItem $dst -File | Where-Object { $_.Extension -in '.png', '.jpg', '.webp' } | ForEach-Object { $_.Name } | Sort-Object
$json = '{ "files": [' + (($files | ForEach-Object { '"' + $_ + '"' }) -join ', ') + '] }'
[IO.File]::WriteAllText((Join-Path $dst 'manifest.json'), $json, (New-Object System.Text.UTF8Encoding $false))
Write-Host "manifest.json: $($files.Count)장"
$have = $files | ForEach-Object { [IO.Path]::GetFileNameWithoutExtension($_) }
$missing = $known | Where-Object { $have -notcontains $_ }
Write-Host ('없는 그림: ' + ($missing -join ', '))
