// 把仓库根目录的网页文件复制到 apk/www，作为 APK 内置资源（离线、秒开）
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..', '..');
const out = path.resolve(__dirname, '..', 'www');
const SKIP = new Set(['apk', 'tools', '.git', '.github', 'node_modules', 'README.md', '_headers', '_routes.json']);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
for (const name of fs.readdirSync(root)) {
  if (SKIP.has(name)) continue;
  // APK 里不需要原始 ttf，网页 CSS 已优先使用 woff2
  fs.cpSync(path.join(root, name), path.join(out, name), {
    recursive: true,
    filter: src => !(/\/otf\/.*\.ttf$/.test(src) && fs.existsSync(src.replace(/\.ttf$/, '.woff2'))) && !/PingFang|人形电脑/.test(src)
  });
}
console.log('web assets copied to', out);
