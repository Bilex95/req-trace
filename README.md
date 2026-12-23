# req-trace

Map requirement IDs to your JUnit test results and see at a glance which requirements have no passing test.

## The problem

Before a release someone always asks "is everything in the spec tested?" The honest answer lives in two places that never meet: a requirements list in a spreadsheet and a test report from CI. QA engineers end up building a traceability matrix by hand, and it is out of date the moment the next run finishes.

## Who it's for

QA engineers, SDETs and developers who own tests and need to show coverage of agreed requirements, for a release sign off or an audit.

## What it does

- Reads a requirements CSV (`id,title,priority`) and any JUnit XML report (Playwright, Cypress, Jest, pytest and node:test can all write one).
- Links tests to requirements through tags in the test name, such as `[REQ-12] rejects an expired card`. One test can carry several tags.
- Marks each requirement passing, failing or untested. A requirement whose only tests were skipped counts as untested, because skipped proves nothing.
- Lists tests that name a requirement ID that is not in the list, which usually means a typo or a removed requirement.
- Exits with code 1 when any high priority requirement is failing or untested.

## Try it

Requires Node 18+. No install step, no dependencies. The requirements and tests are invented.

```bash
node cli.js examples/requirements.csv examples/junit.xml
node --test
```

Of the 5 sample requirements, 2 pass, 1 fails, 2 are untested (one only had a skipped test), and one test names an unknown requirement.

To combine reports from multiple test shards, pass all XML report paths:

```bash
node cli.js requirements.csv shard1.xml shard2.xml
```

## Acceptance criteria

- Self closing and full `<testcase>` elements are both read, with XML entities decoded.
- One failing linked test makes a requirement failing, even if others passed.
- Skipped tests never count as coverage.
- Tags for unknown requirement IDs are reported in their own section.
- The exit code is 1 only when a high priority requirement is failing or untested.

## How it's built

`src/trace.js` has `parseJUnit` (regular expressions over the report, no XML library), `parseRequirements`, `trace`, `blockers` and `toMarkdown`. It runs after your test job, so it never needs access to the app under test.

## Limits and safety

- Coverage here means "a tagged test exists and passed", not that the test is a good one. Review the tests behind critical requirements.
- The JUnit reader handles the common report shapes; very unusual XML (CDATA test names, for example) may need a real parser.
- It only reads files and prints a report. A person still decides whether to ship.

## Contribute

- Accept several JUnit files and merge their results.
- Add a `--csv` output so the matrix can go back into the spreadsheet.
- Show which test names each requirement maps to, behind a `--verbose` flag.

---

Scaffolded by an automated weekly pipeline, then refined by hand — see the factory repo for how it works.
