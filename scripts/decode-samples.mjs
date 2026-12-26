import fs from "node:fs";
import path from "node:path";
const src = "samples-b64";
const dst = "public/soulmate-samples";
fs.mkdirSync(dst, { recursive: true });
for (const f of fs.readdirSync(src)) {
  if (!f.endsWith(".b64")) continue;
  const out = path.join(dst, f.replace(/\.b64$/, ".jpg"));
  fs.writeFileSync(out, Buffer.from(fs.readFileSync(path.join(src, f), "utf8"), "base64"));
}
