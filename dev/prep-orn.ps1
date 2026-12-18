Add-Type -AssemblyName System.Drawing
$code = @'
using System;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
public static class OrnCut {
  public static void Run(string srcPath, string dstPath) {
    using (var src = new Bitmap(srcPath))
    using (var dst = new Bitmap(src.Width, src.Height, PixelFormat.Format32bppArgb)) {
      var rect = new Rectangle(0, 0, src.Width, src.Height);
      var sd = src.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      var dd = dst.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
      byte[] sb = new byte[sd.Stride * src.Height];
      Marshal.Copy(sd.Scan0, sb, 0, sb.Length);
      byte[] db = new byte[dd.Stride * src.Height];
      for (int y = 0; y < src.Height; y++) {
        for (int x = 0; x < src.Width; x++) {
          int o = y * sd.Stride + x * 4;
          byte b = sb[o], g = sb[o + 1], r = sb[o + 2];
          double warm = (r + g) / 510.0;
          double blue = Math.Max(0.0, (b / 255.0 - 0.62)) / 0.30 * 0.8;
          double key = Math.Max(warm, blue);
          double a = Math.Max(0.0, Math.Min(1.0, (key - 0.30) / 0.28));
          a = a * a * (3 - 2 * a);
          db[o] = b; db[o + 1] = g; db[o + 2] = r; db[o + 3] = (byte)(a * 255);
        }
      }
      Marshal.Copy(db, 0, dd.Scan0, db.Length);
      src.UnlockBits(sd); dst.UnlockBits(dd);
      dst.Save(dstPath, ImageFormat.Png);
    }
  }
}
'@
Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
[OrnCut]::Run('D:\AI work\Qoder\duimian\assets\card-front-4.jpg', 'D:\AI work\Qoder\duimian\assets\orn-frame.png')
Write-Output 'done'
