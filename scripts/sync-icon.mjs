import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePng = path.join(rootDir, 'public', 'icon.png');
const targetIco = path.join(rootDir, 'build', 'icon.ico');

if (!fs.existsSync(sourcePng)) {
  console.warn(`[sync-icon] ${sourcePng} tidak ditemukan, melewati pembuatan icon.ico.`);
  process.exit(0);
}

const tempPng = path.join(rootDir, 'build', '.icon-256.tmp.png');

const psScript = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${sourcePng.replace(/'/g, "''")}')
$size = 256
$bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::Transparent)
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$scale = [Math]::Min($size / $src.Width, $size / $src.Height)
$w = [int][Math]::Round($src.Width * $scale)
$h = [int][Math]::Round($src.Height * $scale)
$x = [int](($size - $w) / 2)
$y = [int](($size - $h) / 2)
$g.DrawImage($src, $x, $y, $w, $h)
$bmp.Save('${tempPng.replace(/'/g, "''")}', [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
$src.Dispose()
`;

try {
  if (process.platform === 'win32') {
    const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      stdio: 'pipe',
    });
  } else {
    fs.copyFileSync(sourcePng, tempPng);
  }

  const pngBytes = fs.readFileSync(tempPng);
  const header = Buffer.alloc(22);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(1, 4); // Image count: 1
  header.writeUInt8(0, 6); // Width: 0 = 256px
  header.writeUInt8(0, 7); // Height: 0 = 256px
  header.writeUInt8(0, 8); // Color palette
  header.writeUInt8(0, 9); // Reserved
  header.writeUInt16LE(1, 10); // Color planes
  header.writeUInt16LE(32, 12); // Bits per pixel
  header.writeUInt32LE(pngBytes.length, 14); // Image size
  header.writeUInt32LE(22, 18); // Offset to image data

  fs.writeFileSync(targetIco, Buffer.concat([header, pngBytes]));
  console.log(`[sync-icon] Generated ${path.relative(rootDir, targetIco)} from public/icon.png`);
} finally {
  if (fs.existsSync(tempPng)) {
    fs.unlinkSync(tempPng);
  }
}
