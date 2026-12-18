// Instant clicks without a model: "点击发送" / "click Save" is matched against
// the accessibility tree and on-device OCR of the current screen, then clicked
// right away. Anything ambiguous or multi-step returns null and goes to the AI.

const VERB =
  /^(?:请|麻烦|帮我|给我|你)?(?:帮我)?(?:(双击)|(右键(?:点击|单击|点)?)|点击一下|点一下|点下|点击|单击|点开|点|选择|选中|切换到|切到|进入|打开)\s*/u;
const TAIL =
  /(?:这个|那个)?(?:按钮|按鈕|选项|選項|标签页|标签|分页|图标|圖標|链接|鏈接|菜单项|菜单|菜單|入口|一下|吧|啊|呀)+$/u;
const MULTI = /然后|然後|并且|並且|接着|接著|之后|之後|再|以及|[,，;；]/u;
const EN =
  /^(?:please\s+)?(double[- ]click|right[- ]click|click(?: on)?|tap(?: on)?|press|select|open)\s+(?:the\s+)?(.+?)(?:\s+(?:button|tab|link|menu|icon|option))?$/i;

function cleanSpoken(text) {
  return String(text || "")
    .trim()
    .replace(/^[「“"'‘]+|[」”"'’]+$/gu, "")
    .replace(/[。！!？?.、\s]+$/u, "")
    .trim();
}

// Returns { label, action } or null.
function parseClickTarget(raw) {
  const text = cleanSpoken(raw);
  if (!text || text.length > 40) return null;
  const en = EN.exec(text);
  if (en) {
    const verb = en[1].toLowerCase();
    const label = cleanSpoken(en[2]);
    if (!label || label.length > 40 || / then | and /i.test(label)) return null;
    return {
      label,
      action: verb.startsWith("double")
        ? "double_click"
        : verb.startsWith("right")
          ? "right_click"
          : "click",
    };
  }
  const verb = VERB.exec(text);
  if (!verb || verb[0].length === 0) return null;
  let label = text.slice(verb[0].length);
  label = label.replace(/^[「“"'‘]+|[」”"'’]+$/gu, "");
  label = label.replace(TAIL, "").trim();
  label = label.replace(/^(?:上面的|下面的|左边的|右边的|那个|这个|里的|里面的)/u, "").trim();
  if (!label || label.length > 24 || MULTI.test(label)) return null;
  return {
    label,
    action: verb[1] ? "double_click" : verb[2] ? "right_click" : "click",
  };
}

const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\s\p{P}\p{S}]+/gu, "");

// Score one piece of visible text against the spoken label.
function score(text, label) {
  const t = norm(text);
  const q = norm(label);
  if (!t || !q) return 0;
  if (t === q) return 100;
  // "发送(S)" or "发送 ⌘↩" still count as the same control.
  if (t.startsWith(q) && t.length <= q.length + 4) return 80;
  if (q.length >= 2 && t.endsWith(q) && t.length <= q.length + 4) return 70;
  if (q.length >= 2 && t.includes(q)) return 40;
  return 0;
}

const inside = (p, r) =>
  r && p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

// items: accessibility controls in 0-1000 space ({name, x, y, ...}).
// ocr: Vision result ({lines:[{t,x,y,w,h,c}]} normalized 0-1).
// exclude: a 0-1000 rectangle to ignore (ReaDive's own bar).
function findTarget(label, { items = [], ocr = null, exclude = null } = {}) {
  const found = [];
  for (const item of items || []) {
    const s = score(item.name, label);
    if (!s) continue;
    const p = { x: item.x, y: item.y };
    if (inside(p, exclude)) continue;
    found.push({ ...p, score: s + 5, label: item.name, source: "ax", item });
  }
  for (const line of ocr?.lines || []) {
    if (!line || typeof line.t !== "string" || (line.c ?? 1) < 0.45) continue;
    const s = score(line.t, label);
    if (!s) continue;
    let cx = line.x + line.w / 2;
    // A long OCR line can hold several words. Aim at the matching part.
    if (s < 100) {
      const text = line.t;
      const at = text.toLowerCase().indexOf(label.toLowerCase());
      if (at >= 0 && text.length > 0)
        cx = line.x + (line.w * (at + label.length / 2)) / text.length;
    }
    const p = {
      x: Math.round(cx * 1000),
      y: Math.round((line.y + line.h / 2) * 1000),
    };
    if (p.x < 0 || p.x > 1000 || p.y < 0 || p.y > 1000) continue;
    if (inside(p, exclude)) continue;
    found.push({ ...p, score: s, label: line.t, source: "ocr" });
  }
  if (!found.length) return null;
  found.sort((a, b) => b.score - a.score);
  const best = found[0];
  if (best.score < 40) return null;
  // The same control seen by both AX and OCR is one target, not two.
  const rivals = found.filter(
    (f) =>
      f !== best &&
      f.score >= best.score - 5 &&
      Math.hypot(f.x - best.x, f.y - best.y) > 25,
  );
  if (rivals.length) return null;
  return best;
}

module.exports = { parseClickTarget, findTarget, score };
