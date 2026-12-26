/** Accepts an array or a newline/comma separated string; trims, de-duplicates (case-insensitive), caps length and count. */
export function cleanNames(input, { max = 25 } = {}) {
  const list = Array.isArray(input) ? input : String(input || "").split(/[\n,]+/);
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const name = String(raw).replace(/\s+/g, " ").trim().slice(0, 60);
    if (name.length < 2 || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push(name);
  }
  return out.slice(0, max);
}

/** "Rising Stars XI" -> "RSX"; one word -> first three letters. */
export function shortNameOf(name) {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? words.map((w) => w[0]).join("") : words[0] || "TM";
  return letters.slice(0, 4).toUpperCase();
}
