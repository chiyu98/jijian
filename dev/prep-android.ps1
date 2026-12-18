Add-Type -AssemblyName System.Drawing
$code = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;

public static class AndroidArt {
  static ImageAttributes HQ() {
    var ia = new ImageAttributes();
    ia.SetWrapMode(WrapMode.TileFlipXY);
    return ia;
  }
  public static string SampleCorner(string srcPath) {
    using (var src = new Bitmap(srcPath)) {
      long r = 0, g = 0, b = 0; int n = 0;
      for (int y = 2; y < 18; y++) for (int x = 2; x < 18; x++) {
        var c = src.GetPixel(x, y); r += c.R; g += c.G; b += c.B; n++;
      }
      return String.Format("#{0:X2}{1:X2}{2:X2}", (int)(r / n), (int)(g / n), (int)(b / n));
    }
  }
  public static void MakeLegacy(string srcPath, string dstPath, int size, bool round) {
    using (var src = new Bitmap(srcPath))
    using (var bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb))
    using (var g = Graphics.FromImage(bmp)) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.SmoothingMode = SmoothingMode.AntiAlias;
      g.Clear(Color.Transparent);
      if (round) {
        using (var path = new GraphicsPath()) {
          path.AddEllipse(0, 0, size, size);
          g.SetClip(path);
          using (var ia = HQ()) g.DrawImage(src, new Rectangle(0, 0, size, size), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel, ia);
        }
      } else {
        using (var ia = HQ()) g.DrawImage(src, new Rectangle(0, 0, size, size), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel, ia);
      }
      bmp.Save(dstPath, ImageFormat.Png);
    }
  }
  public static void MakeForeground(string srcPath, string dstPath, int canvas) {
    using (var src = new Bitmap(srcPath))
    using (var bmp = new Bitmap(canvas, canvas, PixelFormat.Format32bppArgb))
    using (var g = Graphics.FromImage(bmp)) {
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.SmoothingMode = SmoothingMode.AntiAlias;
      g.Clear(Color.Transparent);
      int size = canvas * 2 / 3;
      int off = (canvas - size) / 2;
      using (var ia = HQ()) g.DrawImage(src, new Rectangle(off, off, size, size), 0, 0, src.Width, src.Height, GraphicsUnit.Pixel, ia);
      bmp.Save(dstPath, ImageFormat.Png);
    }
  }
  static GraphicsPath RoundRect(RectangleF r, float rad) {
    var p = new GraphicsPath();
    float d = rad * 2;
    p.AddArc(r.X, r.Y, d, d, 180, 90);
    p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
    p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
    p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
    p.CloseFigure();
    return p;
  }
  static void DrawSpaced(Graphics g, string text, Font font, Color color, float cx, float y, float spacing) {
    float total = 0;
    var widths = new float[text.Length];
    using (var sf = StringFormat.GenericTypographic) {
      for (int i = 0; i < text.Length; i++) {
        widths[i] = g.MeasureString(text[i].ToString(), font, 10000, sf).Width;
        total += widths[i];
      }
      total += spacing * Math.Max(0, text.Length - 1);
      float x = cx - total / 2f;
      using (var brush = new SolidBrush(color)) {
        for (int i = 0; i < text.Length; i++) {
          g.DrawString(text[i].ToString(), font, brush, x, y, sf);
          x += widths[i] + spacing;
        }
      }
    }
  }
  public static void MakeSplash(string srcPath, string dstPath, int w, int h) {
    using (var src = new Bitmap(srcPath))
    using (var bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb))
    using (var g = Graphics.FromImage(bmp)) {
      g.SmoothingMode = SmoothingMode.AntiAlias;
      g.InterpolationMode = InterpolationMode.HighQualityBicubic;
      g.PixelOffsetMode = PixelOffsetMode.HighQuality;
      g.TextRenderingHint = TextRenderingHint.AntiAlias;
      Color bg = Color.FromArgb(0x07, 0x0a, 0x17);
      g.Clear(bg);
      float min = Math.Min(w, h);
      float gx = w * 0.5f, gy = h * 0.44f;
      float gr = Math.Max(w, h) * 0.62f;
      using (var path = new GraphicsPath()) {
        path.AddEllipse(gx - gr, gy - gr * 0.86f, gr * 2, gr * 1.72f);
        using (var pgb = new PathGradientBrush(path)) {
          pgb.CenterColor = Color.FromArgb(0x24, 0x2c, 0x78);
          pgb.SurroundColors = new Color[] { bg };
          pgb.CenterPoint = new PointF(gx, gy);
          g.FillPath(pgb, path);
        }
      }
      float icon = min * 0.38f;
      float tx = (w - icon) / 2f;
      float titleSize = icon * 0.44f;
      float sloganSize = icon * 0.098f;
      using (var titleFont = new Font("SimSun", titleSize, FontStyle.Bold, GraphicsUnit.Pixel))
      using (var slogFont = new Font("Microsoft YaHei", sloganSize, FontStyle.Regular, GraphicsUnit.Pixel)) {
        float titleH = titleSize * 1.08f;
        float slogH = sloganSize * 1.5f;
        float gap1 = icon * 0.11f;
        float gap2 = icon * 0.02f;
        float total = icon + gap1 + titleH + gap2 + slogH;
        float top = h * 0.47f - total / 2f;
        var irect = new RectangleF(tx, top, icon, icon);
        float inset = src.Width * 0.028f;
        using (var clip = RoundRect(irect, icon * 0.235f)) {
          var st = g.Save();
          g.SetClip(clip);
          using (var ia = HQ()) g.DrawImage(src, Rectangle.Round(irect), inset, inset, src.Width - inset * 2, src.Height - inset * 2, GraphicsUnit.Pixel, ia);
          g.Restore(st);
        }
        float ty = top + icon + gap1;
        DrawSpaced(g, "\u65e2\u89c1", titleFont, Color.FromArgb(0xF3, 0xD4, 0x92), w / 2f, ty, titleSize * 0.18f);
        float sy = ty + titleH + gap2;
        DrawSpaced(g, "\u4e0e\u541b\u521d\u76f8\u8bc6 \u00b7 \u72b9\u5982\u6545\u4eba\u5f52", slogFont, Color.FromArgb(0xC9, 0xD2, 0xFF), w / 2f, sy + (slogH - sloganSize * 1.32f) / 2f, sloganSize * 0.30f);
      }
      bmp.Save(dstPath, ImageFormat.Png);
    }
  }
}
'@
Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$src = Join-Path $root 'assets\icon-1024.png'
$res = Join-Path $root 'android\app\src\main\res'

$corner = [AndroidArt]::SampleCorner($src)
Write-Output "icon corner: $corner"
$icBgXml = "<?xml version=`"1.0`" encoding=`"utf-8`"?>`r`n<resources>`r`n    <color name=`"ic_launcher_background`">$corner</color>`r`n</resources>`r`n"
Set-Content -Path (Join-Path $res 'values\ic_launcher_background.xml') -Value $icBgXml -Encoding UTF8

$dens = @(
  @{ n='mdpi'; l=48; f=108; pt=@(320,480); ld=@(480,320) },
  @{ n='hdpi'; l=72; f=162; pt=@(480,800); ld=@(800,480) },
  @{ n='xhdpi'; l=96; f=216; pt=@(720,1280); ld=@(1280,720) },
  @{ n='xxhdpi'; l=144; f=324; pt=@(960,1600); ld=@(1600,960) },
  @{ n='xxxhdpi'; l=192; f=432; pt=@(1280,1920); ld=@(1920,1280) }
)
foreach ($d in $dens) {
  $mip = Join-Path $res ("mipmap-" + $d.n)
  New-Item -ItemType Directory -Force -Path $mip | Out-Null
  [AndroidArt]::MakeLegacy($src, (Join-Path $mip 'ic_launcher.png'), $d.l, $false)
  [AndroidArt]::MakeLegacy($src, (Join-Path $mip 'ic_launcher_round.png'), $d.l, $true)
  [AndroidArt]::MakeForeground($src, (Join-Path $mip 'ic_launcher_foreground.png'), $d.f)
  $pp = Join-Path $res ("drawable-port-" + $d.n)
  New-Item -ItemType Directory -Force -Path $pp | Out-Null
  [AndroidArt]::MakeSplash($src, (Join-Path $pp 'splash.png'), $d.pt[0], $d.pt[1])
  $lp = Join-Path $res ("drawable-land-" + $d.n)
  New-Item -ItemType Directory -Force -Path $lp | Out-Null
  [AndroidArt]::MakeSplash($src, (Join-Path $lp 'splash.png'), $d.ld[0], $d.ld[1])
  Write-Output ("done " + $d.n)
}
[AndroidArt]::MakeSplash($src, (Join-Path $res 'drawable\splash.png'), 480, 320)
Write-Output 'android art done'
