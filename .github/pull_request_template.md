<!--
P0.7 review rules (see AGENTS.md and docs/ci-and-testing.md):
- One task, one branch, one PR, always targeting release/2.0.
- Frank reviews and merges every PR. An agent's job ends at a green,
  reviewed PR — not at a merge.
- Every PR carries a brief test report: what ran, where, results.
  Never claim a check passed that did not run.
-->

## Summary

<!-- What changed and why. Link the plan item (e.g. hub P0.x) it implements. -->

## Test report

<!-- What ran, where it ran (local / CI), and the exact result of each.
     Delete lines that genuinely do not apply; do not leave a check
     ambiguous. -->

- [ ] `npm ci` clean
- [ ] `npx expo install --check` up to date
- [ ] `npx expo-doctor` 20/20
- [ ] `npm run typecheck` clean
- [ ] `npm run lint:strict` zero findings (P0-owned paths)
- [ ] `npm run lint` baseline unchanged (1 error + 8 warnings, legacy only)
- [ ] `npm run format:check` passes
- [ ] Node suites: test:config / test:api / test:gate / test:auth / test:links — counts:
- [ ] `npm run test:jest` — suites/tests:
- [ ] `npx expo export --platform android` succeeds
- [ ] Checks that could NOT run here, stated plainly (e.g. native builds, device runs):

## Hygiene attestations

- [ ] No secrets, credentials, tokens, or personal data in the diff (code, comments, fixtures, logs, or this description). Env values appear as names/placeholders only.
- [ ] No generated outputs committed (build artifacts, exports, test scratch); anything that can be local stayed local.
- [ ] App identity untouched (bundle ID, Android package, Firebase project, EAS project, URL scheme, brand assets) — or Frank's explicit approval is linked.
- [ ] Scope is tight: no unrelated refactors, no backend contract changes, no direct changes to release/2.0 or main.

## Review

- [ ] **Independent review completed**: someone other than the author (a reviewer agent or a person) verified this diff against the task scope before merge.
- [ ] AI assistance used for this change: <!-- tool/model, or "none" -->
