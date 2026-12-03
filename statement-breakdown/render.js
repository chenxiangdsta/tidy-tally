// Grouping, totals, match check and the Results view.
// Phase 1 skeleton: plain lists, no bars or expanders. Dev B builds the real layout in B3.
// Sums always come from the parsed lines, never from numbers in the server's answer.

export function money(cents) {
  return "$" + (cents / 100).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * @returns {{ count:number, totalCents:number, categories:{name:string,cents:number,lines:object[]}[],
 *             others: {name:string,cents:number,lines:object[]} | null, matches:boolean }}
 */
export function summarise(lines, answer) {
  const byId = new Map(lines.map((l) => [l.id, l]));
  const groups = new Map();
  const seen = new Set();
  for (const a of answer.assignments || []) {
    const line = byId.get(a.id);
    if (!line || seen.has(a.id)) continue;
    seen.add(a.id);
    const g = groups.get(a.category) || { name: a.category, cents: 0, lines: [] };
    g.cents += line.cents;
    g.lines.push(line);
    groups.set(a.category, g);
  }
  const totalCents = lines.reduce((s, l) => s + l.cents, 0);
  const groupedCents = [...groups.values()].reduce((s, g) => s + g.cents, 0);
  const categories = [...groups.values()].filter((g) => g.name !== "Others").sort((a, b) => b.cents - a.cents);
  return {
    count: lines.length,
    totalCents,
    categories,
    others: groups.get("Others") || null,
    matches: seen.size === lines.length && groupedCents === totalCents,
  };
}

// textContent only, never innerHTML: merchant text comes from a file the user picked.
function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

function group(g) {
  const box = el("section", null, "group");
  box.append(el("h3", `${g.name} · ${money(g.cents)} · ${g.lines.length} lines`));
  const list = el("ul");
  for (const l of g.lines) list.append(el("li", `${l.date} · ${l.text} · ${money(l.cents)}`));
  box.append(list);
  return box;
}

export function renderResults(container, s, moneyInCents) {
  const parts = [
    el("p", money(s.totalCents), "total"),
    el("p", `spent · money in ${money(moneyInCents)}`),
    el("p", `${s.count} lines · ${money(s.totalCents)} · matches your statement`, "check"),
    ...s.categories.map(group),
  ];
  if (s.others) parts.push(group(s.others));
  container.replaceChildren(...parts);
}
