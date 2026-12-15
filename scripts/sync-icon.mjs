import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePng = path.join(rootDir, 'public', 'icon.png');
const targetBuildIco = path.join(rootDir, 'build', 'icon.ico');
const targetPublicIco = path.join(rootDir, 'public', 'icon.ico');
const SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];

if (!fs.existsSync(sourcePng)) {
  console.warn(`[sync-icon] ${sourcePng} tidak ditemukan, melewati pembuatan icon.ico.`);
  process.exit(0);
}

const tempDir = path.join(rootDir, 'build', '.icon-tmp');
fs.mkdirSync(tempDir, { recursive: true });

function buildDibFromTopDownBgra(bgraTopDown, size) {
  const xorSize = size * size * 4;
  const andStride = Math.ceil(size / 32) * 4;
  const andSize = andStride * size;
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(xorSize, 20);

  const xorBuf = Buffer.alloc(xorSize);
  const andBuf = Buffer.alloc(andSize);
  const rowBytes = size * 4;

  for (let y = 0; y < size; y++) {
    const srcRow = (size - 1 - y) * rowBytes;
    const dstXorRow = y * rowBytes;
    bgraTopDown.copy(xorBuf, dstXorRow, srcRow, srcRow + rowBytes);
    const dstAndRow = y * andStride;
    for (let x = 0; x < size; x++) {
      if (bgraTopDown[srcRow + x * 4 + 3] === 0) {
        andBuf[dstAndRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return Buffer.concat([header, xorBuf, andBuf]);
}

function buildIcoFile(entries) {
  const dirOffset = 6 + 16 * entries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  let dataOffset = dirOffset;
  const dirEntries = entries.map((entry) => {
    const dir = Buffer.alloc(16);
    dir.writeUInt8(entry.size >= 256 ? 0 : entry.size, 0);
    dir.writeUInt8(entry.size >= 256 ? 0 : entry.size, 1);
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(entry.payload.length, 8);
    dir.writeUInt32LE(dataOffset, 12);
    dataOffset += entry.payload.length;
    return dir;
  });

  return Buffer.concat([header, ...dirEntries, ...entries.map((e) => e.payload)]);
}

const psScript = `
Add-Type -AssemblyName System.Drawing
$src = [System.Drawing.Image]::FromFile('${sourcePng.replace(/'/g, "''")}')
$attrs = New-Object System.Drawing.Imaging.ImageAttributes
$attrs.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
foreach ($size in @(${SIZES.join(',')})) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $scale = [Math]::Min($size / $src.Width, $size / $src.Height)
  $w = [int][Math]::Round($src.Width * $scale)
  $h = [int][Math]::Round($src.Height * $scale)
  $x = [int][Math]::Floor(($size - $w) / 2)
  $y = [int][Math]::Floor(($size - $h) / 2)
  $destRect = New-Object System.Drawing.Rectangle($x, $y, $w, $h)
  $g.DrawImage($src, $destRect, 0, 0, $src.Width, $src.Height, [System.Drawing.GraphicsUnit]::Pixel, $attrs)
  $g.Dispose()
  if ($size -ge 256) {
    $bmp.Save(('${tempDir.replace(/'/g, "''")}\\icon-' + $size + '.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  } else {
    $rect = New-Object System.Drawing.Rectangle(0, 0, $size, $size)
    $data = $bmp.LockBits($rect, [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $bytes = New-Object byte[] ($size * $size * 4)
    for ($row = 0; $row -lt $size; $row++) {
      $ptr = [IntPtr]($data.Scan0.ToInt64() + $row * $data.Stride)
      [System.Runtime.InteropServices.Marshal]::Copy($ptr, $bytes, $row * $size * 4, $size * 4)
    }
    $bmp.UnlockBits($data)
    [System.IO.File]::WriteAllBytes(('${tempDir.replace(/'/g, "''")}\\icon-' + $size + '.bgra'), $bytes)
  }
  $bmp.Dispose()
}
$attrs.Dispose()
$src.Dispose()
`;

try {
  if (process.platform !== 'win32') {
    throw new Error('Multi-size ICO generation requires Windows System.Drawing.');
  }
  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
    stdio: 'pipe',
  });

  const entries = SIZES.map((size) => {
    if (size >= 256) {
      return { size, payload: fs.readFileSync(path.join(tempDir, `icon-${size}.png`)) };
    }
    const bgra = fs.readFileSync(path.join(tempDir, `icon-${size}.bgra`));
    return { size, payload: buildDibFromTopDownBgra(bgra, size) };
  });

  const icoBuffer = buildIcoFile(entries);
  fs.writeFileSync(targetBuildIco, icoBuffer);
  fs.writeFileSync(targetPublicIco, icoBuffer);
  console.log(
    `[sync-icon] Generated multi-size ICO (${SIZES.join(', ')}px) to build/icon.ico & public/icon.ico`,
  );
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
