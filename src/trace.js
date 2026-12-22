// Joins a requirements list to a JUnit XML test report, using requirement IDs
// written in test names, e.g. "[REQ-12] rejects an expired card".

const TAG = /\[([A-Z][A-Z0-9]*-\d+)\]/g;

function decode(s) {
  return String(s)
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

// Every <testcase> with its name and outcome: passed, failed or skipped.
// Handles both <testcase .../> and <testcase ...>...</testcase>.
function parseJUnit(xml) {
  const cases = [];
  const re = /<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g;
  let m;
  while ((m = re.exec(String(xml)))) {
    const attrs = m[1];
    const name = decode((attrs.match(/\bname="([^"]*)"/) || [])[1] || "");
    const classname = decode((attrs.match(/\bclassname="([^"]*)"/) || [])[1] || "");
    const body = m[3] || "";
    const outcome = /<(failure|error)\b/.test(body) ? "failed" : /<skipped\b/.test(body) ? "skipped" : "passed";
    cases.push({ name, classname, outcome });
  }
  return cases;
}

// Simple CSV with a header row: id,title,priority. Titles may be quoted.
function parseRequirements(text) {
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n").filter((l) => l.trim() !== "");
  const keys = lines[0].split(",").map((k) => k.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const cells = [];
    let cur = "";
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q && ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = !q;
      else if (ch === "," && !q) { cells.push(cur); cur = ""; }
      else cur += ch;
    }
    cells.push(cur);
    return Object.fromEntries(keys.map((k, i) => [k, (cells[i] || "").trim()]));
  });
}

// status per requirement:
//   passing   at least one linked test, and every linked test passed
//   failing   at least one linked test failed
//   untested  no linked test, or every linked test was skipped
function trace(requirements, cases) {
  const known = new Set(requirements.map((r) => r.id));
  const linked = new Map(requirements.map((r) => [r.id, []]));
  const orphans = [];
  for (const c of cases) {
    const ids = [...c.name.matchAll(TAG)].map((x) => x[1]);
    for (const id of ids) {
      if (known.has(id)) linked.get(id).push(c);
      else orphans.push({ id, test: c.name });
    }
  }
  const rows = requirements.map((r) => {
    const tests = linked.get(r.id);
    const ran = tests.filter((t) => t.outcome !== "skipped");
    const status = ran.some((t) => t.outcome === "failed") ? "failing" : ran.length ? "passing" : "untested";
    return { id: r.id, title: r.title, priority: (r.priority || "normal").toLowerCase(), status, tests: tests.length };
  });
  return { rows, orphans };
}

// A release is blocked when a high priority requirement is failing or untested.
function blockers(rows) {
  return rows.filter((r) => r.priority === "high" && r.status !== "passing");
}

const ORDER = { failing: 0, untested: 1, passing: 2 };

function toMarkdown({ rows, orphans }) {
  const n = (s) => rows.filter((r) => r.status === s).length;
  const lines = [
    "## Requirement coverage",
    "",
    `${rows.length} requirement(s): ${n("passing")} passing, ${n("failing")} failing, ${n("untested")} untested. ${blockers(rows).length} high priority blocker(s).`,
    "",
    "| Requirement | Priority | Status | Tests |",
    "| --- | --- | --- | --- |",
  ];
  for (const r of [...rows].sort((a, b) => ORDER[a.status] - ORDER[b.status] || a.id.localeCompare(b.id))) {
    lines.push(`| ${cell(r.id)} ${cell(r.title)} | ${cell(r.priority)} | ${r.status} | ${r.tests} |`);
  }
  if (orphans.length) {
    lines.push("", "### Tests that name an unknown requirement", "");
    for (const o of orphans) lines.push(`- ${cell(o.id)}: ${cell(o.test)}`);
  }
  return lines.join("\n");
}

function cell(v) {
  return String(v ?? "").replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
}

module.exports = { parseJUnit, parseRequirements, trace, blockers, toMarkdown };
