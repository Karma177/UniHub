# UniHub Opaque-Box E2E Test Suite (`tests/e2e/`)

Requirement-driven, opaque-box End-to-End verification suite covering the UniHub Progressive Migration (`F1`–`F12`) across Webapp, Mobile PWA, Chrome/Firefox MV3 Extensions, SQLite `.sql` persistence, Authentication, and Cross-Client Synchronization.

## Architecture

- `tests/e2e/harness.ts` — Shared opaque-box test runner (`runTestSuite`), strict contract types (`TierNumber`, `FeatureId`, `E2ETestCase`, `E2ETestResult`, `TierSummary`, `SuiteSummary`), assertion utilities, temp directory & `node:sqlite` (`DatabaseSync`) lifecycle helpers, dual-mode isolated Express/HTTP test server launcher (`createApp` in-process or ephemeral-port child-process `spawn`), HTTP JSON/text client with Bearer auth, HTML/manifest/SW/CSS build artifact inspectors (`dist/`, `dist-chrome/`, `dist-firefox/`), React SSR & `Object.defineProperty`-safe browser-global isolation (`withBrowserGlobals`), and Windows-safe command runner.
- `tests/e2e/run-e2e.ts` — CLI entrypoint supporting tier selection, feature filtering, and machine-readable JSON reporting.
- `tests/e2e/tier1.ts` — Tier 1: Feature Coverage (Category-Partition Happy Paths, `F1`–`F12`).
- `tests/e2e/tier2.ts` — Tier 2: Boundary, Corner & Negative Cases (`F1`–`F12`).
- `tests/e2e/tier3.ts` — Tier 3: Cross-Feature Pairwise Combinatorial Tests.
- `tests/e2e/tier4.ts` — Tier 4: Real-World Multi-Feature End-User Scenarios.

## 4-Tier Methodology & Coverage Thresholds

| Tier | Methodology | Minimum Threshold | Milestone Populated |
|------|-------------|-------------------|---------------------|
| Tier 1 | Category-Partition Happy Paths (`>=5` per feature `F1`–`F12`) | `>= 60` | E2E-M2 |
| Tier 2 | Boundary Value Analysis & Negative Cases (`>=5` per feature `F1`–`F12`) | `>= 60` | E2E-M2 |
| Tier 3 | Pairwise Cross-Feature Combinatorial Interactions | `>= 12` | E2E-M3 |
| Tier 4 | Real-World End-User Workload Scenarios | `>= 6` | E2E-M3 |
| **Total** | Full E2E Suite | **`>= 138`** | **E2E-M2 + E2E-M3** |

## CLI Commands

```powershell
# Run all tiers (human-readable report)
npx.cmd tsx tests/e2e/run-e2e.ts

# Run a specific tier (1, 2, 3, 4, or all)
npx.cmd tsx tests/e2e/run-e2e.ts --tier=1
npx.cmd tsx tests/e2e/run-e2e.ts --tier 2

# Filter by a single feature (F1..F12)
npx.cmd tsx tests/e2e/run-e2e.ts --feature=F1
npx.cmd tsx tests/e2e/run-e2e.ts --tier=1 --feature=F8

# Emit pure machine-readable JSON (SuiteSummary) to stdout
npx.cmd tsx tests/e2e/run-e2e.ts --tier=1 --json

# Display CLI help
npx.cmd tsx tests/e2e/run-e2e.ts --help
```

## Progressive Execution Semantics (M1 → M2 → M3)

- **Exit Code**: The runner exits with `0` if and only if `summary.failed === 0`, and `1` if any executed test fails or if invalid CLI flags/values are provided.
- **E2E-M1 (Current Scaffolding)**: `tier1.ts`–`tier4.ts` export typed empty arrays (`[]`) while the harness, CLI runner, and contracts are established without fake passing tests.
- **E2E-M2 / E2E-M3 vs Implementation Milestones**: When tests targeting unbuilt M2/M3 features are executed before those implementation milestones land, those tests legitimately fail and the runner exits `1`. As M1 → M2 → M3 complete, feature-filtered (`--feature=...`) and full-suite runs converge to `0` failures.

## Opaque-Box Isolation Rules

1. **No Source Coupling or Internal Mocks**: Tests interact strictly through public entrypoints — React component props & SSR output, HTTP REST endpoints, `node:sqlite` execution of `server/schema.sql`, and built `dist/`, `dist-chrome/`, `dist-firefox/` outputs.
2. **Per-Test Temp DB & Ephemeral Port**: Every backend/SQLite test allocates an isolated temporary directory under `os.tmpdir()` and binds HTTP servers to `127.0.0.1` on ephemeral port `0` (never colliding with port `3001` or workspace state).
3. **Deterministic Cleanup**: `openTempSqliteDb().cleanup()` closes the `DatabaseSync` handle before removing the temp directory (preventing Windows `EBUSY`), `startTestServer().stop()` tears down HTTP servers / spawned child process trees, and `withBrowserGlobals()` restores original `globalThis` property descriptors in `finally` blocks.
4. **Extension Isolation**: Build checks inspect actual HTML asset references rather than stale files in `assets/` and verify that web-only PWA artifacts (`manifest.webmanifest`, `sw.js`) never leak into `dist-chrome/` or `dist-firefox/`.
