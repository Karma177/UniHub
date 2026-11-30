import {
  ALL_FEATURES,
  ALL_TIERS,
  runTestSuite,
  type E2ETestCase,
  type E2ETestResult,
  type FeatureId,
  type TierNumber
} from './harness';
import { getTier1Tests } from './tier1';
import { getTier2Tests } from './tier2';
import { getTier3Tests } from './tier3';
import { getTier4Tests } from './tier4';

interface ParsedCliOptions {
  tiers: TierNumber[];
  feature?: FeatureId;
  json: boolean;
  help: boolean;
}

const VALID_TIER_STRINGS = new Set(['1', '2', '3', '4', 'all']);
const VALID_FEATURE_SET = new Set<string>(ALL_FEATURES);

function printUsage(): void {
  const usage = [
    'Usage: npx.cmd tsx tests/e2e/run-e2e.ts [options]',
    '',
    'Options:',
    '  --tier=<1|2|3|4|all>      Select tier to execute (default: all)',
    '  --feature=<F1..F12>       Filter tests covering a specific FeatureId',
    '  --json                    Emit machine-readable SuiteSummary JSON to stdout',
    '  -h, --help                Show this help message'
  ].join('\n');
  process.stdout.write(`${usage}\n`);
}

function parseTierValue(raw: string): TierNumber[] {
  if (!VALID_TIER_STRINGS.has(raw)) {
    throw new Error(
      `Invalid --tier value "${raw}". Expected one of: 1, 2, 3, 4, all.`
    );
  }
  if (raw === 'all') {
    return [...ALL_TIERS];
  }
  return [Number(raw) as TierNumber];
}

function parseFeatureValue(raw: string): FeatureId {
  if (!VALID_FEATURE_SET.has(raw)) {
    throw new Error(
      `Invalid --feature value "${raw}". Expected one of: ${ALL_FEATURES.join(', ')}.`
    );
  }
  return raw as FeatureId;
}

function parseCliArgs(argv: string[]): ParsedCliOptions {
  let tiers: TierNumber[] = [...ALL_TIERS];
  let feature: FeatureId | undefined;
  let json = false;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--help' || arg === '-h') {
      help = true;
      continue;
    }

    if (arg === '--json') {
      json = true;
      continue;
    }

    if (arg === '--tier') {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('-')) {
        throw new Error('Missing value for --tier. Expected one of: 1, 2, 3, 4, all.');
      }
      tiers = parseTierValue(next);
      i++;
      continue;
    }

    if (arg.startsWith('--tier=')) {
      const val = arg.slice('--tier='.length);
      if (val.length === 0) {
        throw new Error('Empty value for --tier=. Expected one of: 1, 2, 3, 4, all.');
      }
      tiers = parseTierValue(val);
      continue;
    }

    if (arg === '--feature') {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('-')) {
        throw new Error(
          `Missing value for --feature. Expected one of: ${ALL_FEATURES.join(', ')}.`
        );
      }
      feature = parseFeatureValue(next);
      i++;
      continue;
    }

    if (arg.startsWith('--feature=')) {
      const val = arg.slice('--feature='.length);
      if (val.length === 0) {
        throw new Error(
          `Empty value for --feature=. Expected one of: ${ALL_FEATURES.join(', ')}.`
        );
      }
      feature = parseFeatureValue(val);
      continue;
    }

    throw new Error(`Unknown CLI argument: "${arg}". Use --help for usage.`);
  }

  return { tiers, feature, json, help };
}

function formatResultLine(result: E2ETestResult): string {
  const tag = result.status === 'PASS' ? '[PASS]' : '[FAIL]';
  const feats = result.features.join(',');
  return `${tag} ${result.id} (${feats}) ${result.name} (${result.durationMs}ms)`;
}

async function main(): Promise<void> {
  let options: ParsedCliOptions;
  try {
    options = parseCliArgs(process.argv.slice(2));
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    process.stderr.write(`Error: ${msg}\n`);
    process.exitCode = 1;
    return;
  }

  if (options.help) {
    printUsage();
    process.exitCode = 0;
    return;
  }

  const allCases: E2ETestCase[] = [
    ...getTier1Tests(),
    ...getTier2Tests(),
    ...getTier3Tests(),
    ...getTier4Tests()
  ];

  // Validate global ID uniqueness across all tiers before feature filtering
  const seenGlobalIds = new Set<string>();
  for (const tc of allCases) {
    if (seenGlobalIds.has(tc.id)) {
      process.stderr.write(`Error: Duplicate E2E test ID "${tc.id}" across tier modules.\n`);
      process.exitCode = 1;
      return;
    }
    seenGlobalIds.add(tc.id);
  }

  const selectedCases = options.feature
    ? allCases.filter((tc) => tc.features.includes(options.feature!))
    : allCases;

  if (!options.json) {
    const tierLabel = options.tiers.join(',');
    const featLabel = options.feature ?? 'all';
    process.stdout.write(
      `UniHub E2E Suite — tiers=[${tierLabel}] feature=${featLabel}\n`
    );
  }

  const summary = await runTestSuite(selectedCases, options.tiers, {
    onResult: options.json
      ? undefined
      : (result) => {
          process.stdout.write(`${formatResultLine(result)}\n`);
          if (result.status === 'FAIL' && result.error) {
            const indented = result.error
              .split('\n')
              .map((line) => `       ${line}`)
              .join('\n');
            process.stdout.write(`${indented}\n`);
          }
        }
  });

  if (options.json) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
  } else {
    process.stdout.write('\n--- Tier Summary ---\n');
    for (const tierSummary of summary.tiers) {
      process.stdout.write(
        `Tier ${tierSummary.tier}: ${tierSummary.passed}/${tierSummary.total} passed, ${tierSummary.failed} failed\n`
      );
    }
    process.stdout.write(
      `Total: ${summary.passed}/${summary.total} passed, ${summary.failed} failed (${summary.durationMs}ms)\n`
    );
  }

  process.exitCode = summary.failed === 0 ? 0 : 1;
}

main().catch((err: unknown) => {
  const msg = err instanceof Error ? err.stack || err.message : String(err);
  process.stderr.write(`Unhandled E2E runner error: ${msg}\n`);
  process.exitCode = 1;
});
