import fs from 'node:fs';
import path from 'node:path';

const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');

if (fs.existsSync(manifestPath)) {
  let xml = fs.readFileSync(manifestPath, 'utf8');
  if (!xml.includes('android:hardwareAccelerated')) {
    xml = xml.replace('<application', '<application\n        android:hardwareAccelerated="true"');
    fs.writeFileSync(manifestPath, xml, 'utf8');
    console.log('Enabled android:hardwareAccelerated="true" in AndroidManifest.xml');
  }
} else {
  console.warn('AndroidManifest.xml not found at', manifestPath);
}
