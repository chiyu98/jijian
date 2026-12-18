// 把网页版静态文件同步到 dist/，供 Capacitor 打包进 Android WebView
// 同时以 app.js 顶部的 APP_VERSION 为准，自动同步 build.gradle 与 package.json 的版本号
import { cpSync, rmSync, mkdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const FILES = ['index.html', 'style.css', 'core.js', 'app.js', 'manifest.webmanifest'];

const appSrc = readFileSync(join(root, 'app.js'), 'utf8');
const vm = appSrc.match(/const APP_VERSION = '([^']+)';/);
if (!vm) { console.error('未在 app.js 中找到 APP_VERSION'); process.exit(1); }
const version = vm[1];
const sm = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
if (!sm) { console.error('APP_VERSION 不是 x.y.z 格式: ' + version); process.exit(1); }
const versionCode = Number(sm[1]) * 10000 + Number(sm[2]) * 100 + Number(sm[3]);
const repoMatch = appSrc.match(/const UPDATE_REPO = '([^']+)';/);

const gradlePath = join(root, 'android', 'app', 'build.gradle');
const gradle = readFileSync(gradlePath, 'utf8');
const nextGradle = gradle
  .replace(/versionCode \d+/, 'versionCode ' + versionCode)
  .replace(/versionName "[^"]*"/, 'versionName "' + version + '"');
if (nextGradle !== gradle) {
  writeFileSync(gradlePath, nextGradle);
  console.log('已同步 build.gradle: versionName ' + version + ', versionCode ' + versionCode);
}

const pkgPath = join(root, 'package.json');
const pkgRaw = readFileSync(pkgPath, 'utf8');
if (JSON.parse(pkgRaw).version !== version) {
  const pkg = JSON.parse(pkgRaw);
  pkg.version = version;
  writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n');
  console.log('已同步 package.json version: ' + version);
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const f of FILES) cpSync(join(root, f), join(dist, f));
cpSync(join(root, 'assets'), join(dist, 'assets'), { recursive: true });

const kb = (p) => (statSync(join(dist, p)).size / 1024).toFixed(1) + ' KB';
console.log('已同步网页到 dist/:');
for (const f of FILES) console.log('  ' + f + '  ' + kb(f));
console.log('  assets/');
console.log('版本 v' + version + '（versionCode ' + versionCode + '）' + (repoMatch ? ' · 更新源 github.com/' + repoMatch[1] : ''));
