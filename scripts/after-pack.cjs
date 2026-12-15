const fs = require('node:fs');
const path = require('node:path');
const { NtExecutable, NtExecutableResource, Data, Resource } = require('resedit');

module.exports = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;

  const icoPath = path.join(context.packager.projectDir, 'build', 'icon.ico');
  if (!fs.existsSync(icoPath)) return;

  const exeName = `${context.packager.appInfo.productFilename}.exe`;
  const exePath = path.join(context.appOutDir, exeName);
  if (!fs.existsSync(exePath)) return;

  const exeBuffer = fs.readFileSync(exePath);
  const exe = NtExecutable.from(exeBuffer);
  const res = NtExecutableResource.from(exe);

  const iconFile = Data.IconFile.from(fs.readFileSync(icoPath));
  const existingGroups = Resource.IconGroupEntry.fromEntries(res.entries);
  const groupId = existingGroups.length > 0 ? existingGroups[0].id : 1;
  const lang = existingGroups.length > 0 ? existingGroups[0].lang : 1033;

  Resource.IconGroupEntry.replaceIconsForResource(
    res.entries,
    groupId,
    lang,
    iconFile.icons.map((item) => item.data),
  );

  res.outputResource(exe);
  const outBuffer = Buffer.from(exe.generate());
  fs.writeFileSync(exePath, outBuffer);
  console.log(`[afterPack] Embedded build/icon.ico into ${exeName}`);
};
