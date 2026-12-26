// يفحص ربط كل ادعاء معروض ببلده: نقطة على الخريطة، أو إقليم، أو موضوع النص، أو «عام» عن قصد. لا ادعاء يسقط بلا سبب مكتوب.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { claimEras } from "./lib/eras.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const T = read("scripts/config/claim_territories.json"), N = read("scripts/config/claim_natural_places.json");
const points = [...read("scripts/config/claim_places.json").places, ...N.places, ...N.wikidata_places].flatMap((p) => p.aliases);
const isos = new Set(Object.values(read("web/data/relations/index.json").countries).map((c) => c.id));
const errors = [], role = new Map();
for (const n of points) { if (role.has(n)) errors.push(`المرادف «${n}» لأكثر من موضع`); role.set(n, "point"); }
for (const [kind, list] of [["territory", T.territories], ["unplaced", T.unplaced]]) for (const x of list) {
  if (role.has(x.name)) errors.push(`«${x.name}» معرّف مرتين`);
  role.set(x.name, kind);
  if (kind === "unplaced" && !x.why?.trim()) errors.push(`«${x.name}» بلا سبب`);
}
for (const x of [...T.territories, ...T.subjects]) for (const i of x.iso3) if (!isos.has(i)) errors.push(`رمز دولة غير معروف: ${i}`);
const subj = new Map(), general = new Map();
for (const [map, list] of [[subj, T.subjects], [general, T.general]]) for (const x of list) {
  if (!x.why?.trim()) errors.push(`${x.claims[0]}: ربط بلا سبب`);
  for (const id of x.claims) { if (map.has(id)) errors.push(`${id}: مكرر`); map.set(id, x); }
}
const seen = new Set(), count = { point: 0, territory: 0, subject: 0, general: 0 };
for (const era of claimEras(ROOT)) for (const c of read(`verification/era${era}/claims.json`)) {
  if (c.status === "rejected") continue;
  seen.add(c.id);
  const kinds = (c.mentions?.places ?? []).map((n) => { if (!role.has(n)) errors.push(`${c.id}: مكان غير معرّف «${n}»`); return role.get(n); });
  const linked = kinds.includes("point") ? "point" : kinds.includes("territory") ? "territory" : subj.has(c.id) ? "subject" : null;
  if (general.has(c.id)) { if (linked) errors.push(`${c.id}: مربوط وعام معاً`); count.general++; }
  else if (!linked) errors.push(`${c.id}: بلا بلد ولا سبب`);
  else count[linked]++;
}
for (const id of [...subj.keys(), ...general.keys()]) if (!seen.has(id)) errors.push(`${id}: في سجل الربط وليس ادعاءً معروضاً`);
console.log(`ربط الادعاءات: ${seen.size} ادعاء. بنقطة ${count.point}، وبإقليم ${count.territory}، وبموضوع النص ${count.subject}، وعام عن قصد ${count.general}`);
if (errors.length) { for (const e of errors) console.log("  - " + e); process.exit(1); }
