#!/usr/bin/env bash
# Headless audit: src/lib/ must contain only pure, deterministic functions.
# Exit codes: 0 = CLEAN, 1 = violations found, 2 = audit run cut short / failed.
set -uo pipefail

cd "$(dirname "$0")/.." || exit 2

command -v claude >/dev/null || { echo "audit-pure-lib: claude CLI not found" >&2; exit 2; }
command -v jq >/dev/null || { echo "audit-pure-lib: jq not found" >&2; exit 2; }

SCHEMA='{
  "type": "object",
  "properties": {
    "findings": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "file": { "type": "string" },
          "line": { "type": "integer" },
          "reason": { "type": "string" }
        },
        "required": ["file", "line", "reason"],
        "additionalProperties": false
      }
    }
  },
  "required": ["findings"],
  "additionalProperties": false
}'

PROMPT='Audit the non-test TypeScript sources in src/lib/ (every src/lib/**/*.ts and *.tsx file, excluding *.test.ts and *.test.tsx).

Project rule: src/lib/ holds pure, deterministic functions only. A violation is any of:
- importing or using React or React hooks (react, react-dom, useState, useEffect, ...);
- DOM or browser APIs: window, document, navigator, localStorage, sessionStorage, fetch, File System Access API handles, setTimeout/setInterval, etc.;
- non-deterministic calls: Date.now(), new Date() with no arguments, Math.random(), crypto.randomUUID(), performance.now();
- module-level mutable state mutated by exported functions, or other side effects (console output, I/O).
Pure type-only references (e.g. a type annotation) and constructing a Date from an explicit argument are not violations.

Use Read, Grep and Glob to inspect the actual source. Report each violation with the repo-relative file path (e.g. src/lib/tree.ts), the exact 1-based line number of the offending code, and a short reason. Report only real violations you have confirmed in the source; if there are none, return an empty findings array. Do not modify anything.'

OUT="$(printf '%s' "$PROMPT" | claude -p \
  --setting-sources project \
  --tools "Read,Grep,Glob" \
  --disallowedTools "mcp__*" \
  --max-turns "${MAX_TURNS:-15}" \
  --max-budget-usd 1 \
  --output-format json \
  --json-schema "$SCHEMA")"
CLAUDE_STATUS=$?

if ! printf '%s' "$OUT" | jq -e 'type == "object"' >/dev/null 2>&1; then
  echo "AUDIT FAILED: no JSON envelope from claude (exit $CLAUDE_STATUS)" >&2
  exit 2
fi

if printf '%s' "$OUT" | jq -e '.subtype != "success" or .is_error == true or .structured_output == null' >/dev/null; then
  SUBTYPE="$(printf '%s' "$OUT" | jq -r '.subtype // "unknown"')"
  echo "AUDIT INCOMPLETE: run was cut short or failed (subtype: $SUBTYPE) - not a clean result" >&2
  exit 2
fi

if printf '%s' "$OUT" | jq -e '(.structured_output.findings | length) > 0' >/dev/null; then
  printf '%s' "$OUT" | jq -r '.structured_output.findings[] | "\(.file):\(.line) - \(.reason)"'
  exit 1
fi

echo "CLEAN"
exit 0
