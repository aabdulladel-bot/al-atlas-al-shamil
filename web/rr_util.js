// أدوات مشتركة لغرفة القراءة (index.html): هي نفسها ما يعرّفه app.js في الخريطة (map.html)، فتعمل
// relations.js في الصفحتين بلا تغيير. جلب JSON بذاكرة مؤقتة، وتهريب النص، وكتابة السنة.
const _jsonCache = new Map();
function getJson(url) {
  if (!_jsonCache.has(url)) _jsonCache.set(url, fetch(url).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }));
  return _jsonCache.get(url);
}
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
const yearLabel = (y) => (y < 0 ? `${-y} ق.م` : `${y}م`);
const yearText = (y) => (String(y) === "modern" ? "اليوم" : yearLabel(Number(y)));
