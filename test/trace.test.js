const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { parseJUnit, parseRequirements, trace, blockers, toMarkdown } = require("../src/trace");

const XML = `<testsuite>
  <testcase classname="a" name="[REQ-1] works &amp; saves"/>
  <testcase classname="a" name="[REQ-2] breaks"><failure message="x">boom</failure></testcase>
  <testcase classname="a" name="[REQ-3] later"><skipped/></testcase>
  <testcase classname="a" name="[REQ-1][REQ-4] two tags"><error>oops</error></testcase>
  <testcase classname="a" name="no tag at all"/>
</testsuite>`;

test("parses self closing and full testcases with outcomes and entities", () => {
  assert.deepStrictEqual(
    parseJUnit(XML).map((c) => [c.name, c.outcome]),
    [
      ["[REQ-1] works & saves", "passed"],
      ["[REQ-2] breaks", "failed"],
      ["[REQ-3] later", "skipped"],
      ["[REQ-1][REQ-4] two tags", "failed"],
      ["no tag at all", "passed"],
    ]
  );
});

test("requirements CSV handles quoted titles with commas", () => {
  const reqs = parseRequirements('id,title,priority\r\nREQ-1,"Pay, then confirm",high\r\n');
  assert.deepStrictEqual(reqs, [{ id: "REQ-1", title: "Pay, then confirm", priority: "high" }]);
});

test("one failing linked test makes a requirement failing; skipped only means untested", () => {
  const reqs = ["REQ-1", "REQ-2", "REQ-3", "REQ-5"].map((id) => ({ id, title: id, priority: "high" }));
  const { rows } = trace(reqs, parseJUnit(XML));
  assert.deepStrictEqual(rows.map((r) => `${r.id}:${r.status}:${r.tests}`), ["REQ-1:failing:2", "REQ-2:failing:1", "REQ-3:untested:1", "REQ-5:untested:0"]);
});

test("tests naming an unknown requirement are listed, not dropped", () => {
  const { orphans } = trace(["REQ-1", "REQ-2", "REQ-3"].map((id) => ({ id, title: id })), parseJUnit(XML));
  assert.deepStrictEqual(orphans.map((o) => [o.id, o.test]), [["REQ-4", "[REQ-1][REQ-4] two tags"]]);
});

test("only high priority requirements that are not passing block a release", () => {
  const rows = [
    { id: "A-1", priority: "high", status: "passing" },
    { id: "A-2", priority: "high", status: "untested" },
    { id: "A-3", priority: "normal", status: "failing" },
  ];
  assert.deepStrictEqual(blockers(rows).map((r) => r.id), ["A-2"]);
});

test("report lists failing first and escapes pipes", () => {
  const md = toMarkdown(trace([{ id: "R-1", title: "a | b", priority: "high" }, { id: "R-2", title: "ok", priority: "normal" }], parseJUnit('<testcase name="[R-2] fine"/>')));
  assert.match(md, /2 requirement\(s\): 1 passing, 0 failing, 1 untested\. 1 high priority blocker\(s\)\./);
  const body = md.split("\n").filter((l) => l.startsWith("| R-"));
  assert.deepStrictEqual(body, ["| R-1 a \\| b | high | untested | 0 |", "| R-2 ok | normal | passing | 1 |"]);
});

test("CLI combines test cases from multiple JUnit reports", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "req-trace-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const reqFile = path.join(dir, "requirements.csv");
  const shard1 = path.join(dir, "shard1.xml");
  const shard2 = path.join(dir, "shard2.xml");

  // Each report covers a different requirement.
  fs.writeFileSync(reqFile, "id,title,priority\nREQ-1,First,high\nREQ-2,Second,high\n");
  fs.writeFileSync(shard1, '<testsuite><testcase name="[REQ-1] first"/></testsuite>');
  fs.writeFileSync(shard2, '<testsuite><testcase name="[REQ-2] second"/></testsuite>');

  // Run the CLI with both reports.
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, "../cli.js"), reqFile, shard1, shard2],
    { encoding: "utf8" }
  );

  assert.strictEqual(result.status, 0, result.stderr);
  assert.match(result.stdout, /2 requirement\(s\): 2 passing, 0 failing, 0 untested\. 0 high priority blocker\(s\)\./);
});
