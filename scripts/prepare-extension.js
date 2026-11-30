import fs from 'node:fs';
import path from 'node:path';

const distDir = path.resolve('dist');
const distChromeDir = path.resolve('dist-chrome');
const distFirefoxDir = path.resolve('dist-firefox');

if (fs.existsSync(distDir)) {
  // Read Firefox & Chrome manifests
  const firefoxManifest = fs.readFileSync('public/manifest.firefox.json', 'utf-8');
  const chromeManifest = fs.readFileSync('public/manifest.chrome.json', 'utf-8');

  // Remove stale extension output dirs before copying
  fs.rmSync(distChromeDir, { recursive: true, force: true });
  fs.rmSync(distFirefoxDir, { recursive: true, force: true });

  // Copy dist to dist-chrome and dist-firefox
  fs.cpSync(distDir, distChromeDir, { recursive: true });
  fs.cpSync(distDir, distFirefoxDir, { recursive: true });

  // Strip web-only PWA files from extension bundles (keep dist/ intact)
  const webOnlyPwaFiles = [
    'manifest.webmanifest',
    'sw.js',
    path.join('icons', 'icon-192.png'),
    path.join('icons', 'icon-512.png')
  ];
  for (const targetDir of [distChromeDir, distFirefoxDir]) {
    for (const relPath of webOnlyPwaFiles) {
      fs.rmSync(path.join(targetDir, relPath), { force: true });
    }
  }

  // Place Chrome manifest in dist-chrome
  fs.writeFileSync(path.join(distChromeDir, 'manifest.json'), chromeManifest);
  // Place Firefox manifest in dist-firefox
  fs.writeFileSync(path.join(distFirefoxDir, 'manifest.json'), firefoxManifest);

  // In default dist/, set Firefox manifest by default (for zero-warning Firefox reload)
  // while keeping manifest.chrome.json accessible
  fs.writeFileSync(path.join(distDir, 'manifest.json'), firefoxManifest);
  fs.writeFileSync(path.join(distDir, 'manifest.firefox.json'), firefoxManifest);
  fs.writeFileSync(path.join(distDir, 'manifest.chrome.json'), chromeManifest);

  console.log('✓ Prepared browser extension bundles:');
  console.log('  - Firefox (dist & dist-firefox): Native sidebar_action, 0 permission warnings');
  console.log('  - Chrome (dist-chrome): Native side_panel with sidePanel permission');
}
