// Grouping, totals, match check and the Results view.
// Sums always come from the parsed lines, never from numbers in the server's answer.

export const OTHERS = "Others";

export function money(cents) {
  return "$" + (cents / 100).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-04" -> "04 Nov" */
export function formatDay(iso) {
  const [, m, d] = iso.split("-");
  return `${d} ${MONTHS[+m - 1]}`;
}

/** ("2026-11-01", "2026-11-30") -> "1 Nov 2026 – 30 Nov 2026" */
export function formatRange(from, to) {
  const f = (iso) => {
    const [y, m, d] = iso.split("-");
    return `${+d} ${MONTHS[+m - 1]} ${y}`;
  };
  return from === to ? f(from) : `${f(from)} – ${f(to)}`;
}

/** 265 -> "26.5%" */
export function formatShare(tenths) {
  return `${(tenths / 10).toFixed(1)}%`;
}

/**
 * Shares of the total in tenths of a percent, rounded by the largest-remainder method so
 * they add to exactly 1000 (100.0%). Integer maths only, so there is no float drift.
 */
export function shareTenths(centsList, total) {
  const scaled = centsList.map((c) => c * 1000);
  const floors = scaled.map((v) => Math.floor(v / total));
  let left = 1000 - floors.reduce((a, b) => a + b, 0);
  const order = scaled
    .map((v, i) => ({ i, rem: v % total }))
    .sort((a, b) => b.rem - a.rem || centsList[b.i] - centsList[a.i] || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i]++;
    left--;
  }
  return floors;
}

/**
 * Groups the parsed lines by the server's answer. The match check is strict: any line the
 * answer leaves out, repeats or invents, a bad category name, or totals that differ,
 * makes `matches` false, and the page then shows the Error state, never a wrong breakdown.
 * @returns {{ count:number, totalCents:number,
 *             categories:{name:string,cents:number,shareTenths:number,lines:object[]}[],
 *             others: {name:string,cents:number,shareTenths:number,lines:object[]} | null,
 *             matches:boolean }}
 */
export function summarise(lines, answer) {
  const byId = new Map(lines.map((l) => [l.id, l]));
  const groups = new Map();
  const seen = new Set();
  const assignments = Array.isArray(answer?.assignments) ? answer.assignments : null;
  let clean = assignments !== null;

  for (const a of assignments ?? []) {
    const line = byId.get(a?.id);
    const named = typeof a?.category === "string" && a.category.trim() !== "";
    if (!line || seen.has(a.id) || !named) {
      clean = false; // unknown id, repeated id or unusable category name
      continue;
    }
    seen.add(a.id);
    const g = groups.get(a.category) || { name: a.category, cents: 0, shareTenths: 0, lines: [] };
    g.cents += line.cents;
    g.lines.push(line);
    groups.set(a.category, g);
  }

  const totalCents = lines.reduce((s, l) => s + l.cents, 0);
  const groupedCents = [...groups.values()].reduce((s, g) => s + g.cents, 0);
  const categories = [...groups.values()]
    .filter((g) => g.name !== OTHERS)
    .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));
  const others = groups.get(OTHERS) || null;

  const shown = others ? [...categories, others] : categories;
  if (totalCents > 0) {
    const tenths = shareTenths(shown.map((g) => g.cents), totalCents);
    shown.forEach((g, i) => (g.shareTenths = tenths[i]));
  }

  return {
    count: lines.length,
    totalCents,
    categories,
    others,
    matches: clean && seen.size === lines.length && groupedCents === totalCents,
  };
}

/** One short sentence group for the screen-reader live region when Results appear. */
export function resultsAnnouncement(s) {
  const n = s.categories.length;
  let where;
  if (n === 0) where = "all in Others";
  else where = `across ${n} ${n === 1 ? "category" : "categories"}${s.others ? " and Others" : ""}`;
  return `Results ready. ${money(s.totalCents)} spent ${where}. ${s.count} lines, matches your statement.`;
}

// ---------- DOM ----------
// textContent only, never innerHTML: merchant text comes from a file the user picked.
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function group(g, open) {
  const box = el("details", null, open ? "group others" : "group");
  box.open = open;

  const head = el("summary");
  const row = el("span", null, "row");
  row.append(el("b", g.name), el("span", `${money(g.cents)} · ${formatShare(g.shareTenths)}`, "num"));
  const track = el("span", null, "track");
  const fill = el("span", null, "fill");
  fill.style.width = `${g.shareTenths / 10}%`;
  track.append(fill);
  head.append(row, track);

  const list = el("ul", null, "lines");
  for (const l of g.lines) {
    const li = el("li");
    li.append(el("span", `${formatDay(l.date)} · ${l.text}`), el("span", money(l.cents), "num"));
    list.append(li);
  }
  box.append(head, list);
  return box;
}

/** Top to bottom: date range, total, money in, match line, categories, Others (open, last). */
export function renderResults(container, s, moneyInCents, range) {
  const parts = [
    el("p", formatRange(range.from, range.to), "sub"),
    el("p", money(s.totalCents), "total"),
    el("p", `spent · money in ${money(moneyInCents)}`, "sub small"),
    el("p", `${s.count} lines · ${money(s.totalCents)} · matches your statement`, "check"),
    ...s.categories.map((g) => group(g, false)),
  ];
  if (s.others) parts.push(group(s.others, true));
  container.replaceChildren(...parts);
}
