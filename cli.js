#!/usr/bin/env node
// Usage: node cli.js <requirements.csv> <junit.xml>
// Exits 1 when a high priority requirement is failing or has no test that ran.
const fs = require("fs");
const { parseJUnit, parseRequirements, trace, blockers, toMarkdown } = require("./src/trace");

const [reqFile, junitFile] = process.argv.slice(2);
if (!reqFile || !junitFile) {
  console.error("Usage: node cli.js <requirements.csv> <junit.xml>");
  process.exit(2);
}
const result = trace(parseRequirements(fs.readFileSync(reqFile, "utf8")), parseJUnit(fs.readFileSync(junitFile, "utf8")));
console.log(toMarkdown(result));
if (blockers(result.rows).length) process.exit(1);
