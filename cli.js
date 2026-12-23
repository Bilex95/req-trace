#!/usr/bin/env node
// Usage: node cli.js <requirements.csv> <junit.xml> [more.xml ...]
// Exits 1 when a high priority requirement is failing or has no test that ran.
const fs = require("fs");
const { parseJUnit, parseRequirements, trace, blockers, toMarkdown } = require("./src/trace");

const [reqFile, ...junitFiles] = process.argv.slice(2);
if (!reqFile || !junitFiles.length) {
  console.error("Usage: node cli.js <requirements.csv> <junit.xml> [more.xml ...]");
  process.exit(2);
}
// Combine test cases from all JUnit reports.
const cases = junitFiles.flatMap((file) =>
  parseJUnit(fs.readFileSync(file, "utf8"))
);

const result = trace(parseRequirements(fs.readFileSync(reqFile, "utf8")), cases);
console.log(toMarkdown(result));
if (blockers(result.rows).length) process.exit(1);
