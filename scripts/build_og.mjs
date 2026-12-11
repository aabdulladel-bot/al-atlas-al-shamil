// صورة المشاركة (web/og.png، 1200×630): تُرسم من شعار الموقع وخطوطه المحلية (web/vendor/fonts.css)، فلا مادة من خارج المشروع.
// الاستعمال: node scripts/build_og.mjs
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
const require = createRequire(import.meta.url);
let pw;
try { pw = require("playwright"); } catch { pw = require("/opt/node-tools/node_modules/playwright"); }
const WEB = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "web");
const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><link rel="stylesheet" href="${pathToFileURL(path.join(WEB, "vendor/fonts.css")).href}">
<style>html,body{margin:0;width:1200px;height:630px;background:radial-gradient(900px 520px at 78% 18%,#0f2a3a 0,#04090F 62%);color:#F3EEE4;font-family:'Noto Kufi Arabic','IBM Plex Sans Arabic',sans-serif}
.w{position:absolute;inset:0;padding:70px 84px;display:flex;flex-direction:column;justify-content:center}
.k{display:flex;align-items:center;gap:18px;font-weight:800;font-size:34px;color:#2ED3B7}
h1{font-weight:900;font-size:128px;line-height:1.05;margin:18px 0 10px}
p{font-family:'IBM Plex Sans Arabic',sans-serif;font-size:34px;line-height:1.6;color:#A3B1C2;margin:0;max-width:980px}
.t{margin-top:34px;display:flex;gap:14px;font-family:'IBM Plex Sans Arabic',sans-serif;font-size:26px}
.t span{border:1.5px solid rgba(140,200,210,.3);border-radius:999px;padding:6px 22px;color:#F3EEE4}</style></head><body><div class="w">
<div class="k"><svg width="64" height="64" viewBox="0 0 64 64"><circle cx="32" cy="33" r="22" fill="none" stroke="#2ED3B7" stroke-width="4"/><path d="M13 40c9-6 29-6 38 0" fill="none" stroke="#F3EEE4" stroke-width="3.2" stroke-linecap="round"/><path d="M16 28c8-5 24-5 32 0" fill="none" stroke="#F3EEE4" stroke-opacity=".5" stroke-width="3.2" stroke-linecap="round"/><circle cx="45" cy="16" r="5" fill="#F2B441"/></svg>الأطلس الشامل</div>
<h1>اقرأ العالم</h1><p>ذاكرة الدول ومصالحها ومآلاتها: ستة آلاف سنة من الخرائط، والتجارة والتصويت والمواثيق اليوم، وكل رقم بمصدره.</p>
<div class="t"><span>ملف لكل دولة</span><span>علاقة أي دولتين</span><span>ورقة مبادرة</span></div></div></body></html>`;
const b = await pw.chromium.launch();
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await p.setContent(html, { waitUntil: "networkidle" });
await p.evaluate(() => document.fonts.ready);
await p.screenshot({ path: path.join(WEB, "og.png") });
await b.close();
console.log("كُتب web/og.png");
