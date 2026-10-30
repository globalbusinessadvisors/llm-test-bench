import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const [root, parent, head, tools, out] = process.argv.slice(2).map((x) => resolve(x));
// Revision arguments are SHAs, not paths.
const revisions = process.argv.slice(3, 5);
const fw = await import(pathToFileURL(join(tools, 'node_modules/@metaharness/flywheel/dist/index.js')));
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' });
for (const file of ['package-lock.json', 'tests/model-identifiers.test.ts',
  'scripts/probe-model-identifiers.mjs']) {
  assert.equal(git('show', revisions[0] + ':' + file), git('show', revisions[1] + ':' + file));
}
const inverse = git('show', revisions[0] + ':src/utils/validators.ts');
const hash = (s) => createHash('sha256').update(s).digest('hex');
const measurements = {};
const run = (cmd, args, seconds) => {
  const r = spawnSync('timeout', ['--kill-after=5', String(seconds), cmd, ...args], {
    cwd: root, encoding: 'utf8', maxBuffer: 8000000, timeout: (seconds + 10) * 1000,
    env: { ...process.env, CARGO_TARGET_DIR: '/tmp/test-bench-oct29c-rust',
      CARGO_INCREMENTAL: '0', CARGO_PROFILE_DEV_DEBUG: '0', CARGO_PROFILE_TEST_DEBUG: '0' },
  });
  return { command: [cmd, ...args], exit: r.status, signal: r.signal,
    stdout: r.stdout || '', stderr: r.stderr || '' };
};
const evaluator = async (policy, suite) => {
  const revision = policy.revision;
  assert(revisions.includes(revision));
  if (!measurements[revision]) {
    git('switch', '--detach', revision);
    const checks = {};
    checks.build = run('npm', ['run', 'build:all'], 90);
    assert.equal(checks.build.exit, 0, checks.build.stderr);
    const probe = run('node', ['scripts/probe-model-identifiers.mjs', root], 20);
    assert.equal(probe.exit, 0);
    const observed = JSON.parse(probe.stdout);
    const testFile = out + '.' + revision + '.tests.json';
    checks.test = run('npm', ['test', '--', '--reporter=json', '--outputFile=' + testFile], 90);
    const tests = JSON.parse(readFileSync(testFile));
    const assertions = tests.testResults.flatMap((x) => x.assertionResults);
    const passing = assertions.filter((x) => x.status === 'passed').map((x) => x.fullName).sort();
    const skipped = assertions.filter((x) => x.status === 'pending' || x.status === 'skipped')
      .map((x) => x.fullName).sort();
    checks.lint = run('npm', ['run', 'lint'], 45);
    checks.types = run('npm', ['run', 'typecheck'], 45);
    checks.format = run('npm', ['run', 'format:check'], 45);
    checks.coverage = run('npm', ['run', 'test:coverage'], 90);
    checks.integration = run('npm', ['run', 'test:integration'], 60);
    checks.audit = run('npm', ['audit', '--json'], 30);
    checks.prodAudit = run('npm', ['audit', '--omit=dev', '--json'], 30);
    checks.rust = run('cargo', ['test', '--locked', '--offline', '--workspace', '-j2'], 120);
    checks.rustFmt = run('cargo', ['fmt', '--all', '--', '--check'], 30);
    measurements[revision] = { observed, checks, passing, skipped,
      failed: assertions.filter((x) => x.status === 'failed').map((x) => x.fullName) };
    writeFileSync(out + '.checkpoint', JSON.stringify(measurements, null, 2));
  }
  const m = measurements[revision];
  const wins = suite.id === 'holdout' ? m.observed.holdout : m.observed.anchor;
  const baseline = measurements[revisions[0]];
  const retains = !baseline || baseline.passing.every((x) => m.passing.includes(x));
  const skippedUnchanged = !baseline || JSON.stringify(baseline.skipped) === JSON.stringify(m.skipped);
  return { primary: wins.filter(Boolean).length / wins.length, noopRate: 0, costPerWin: 0,
    regressed: !retains || !skippedUnchanged || Object.values(m.checks).some((x) => x.exit !== 0),
    itemWins: wins };
};
try {
  const result = await fw.runFlywheelGenerations({
    rootPolicy: { revision: revisions[0] },
    proposer: async () => ({ value: revisions[1], summary: 'Accept namespaced and tagged provider model IDs',
      inverse: { path: 'src/utils/validators.ts', parentBytes: inverse, sha256: hash(inverse) } }),
    evaluator, holdout: { id: 'holdout', items: [0, 1, 2, 3, 4] },
    anchor: { id: 'anchor', items: Array.from({ length: 12 }, (_, i) => i) },
    maxGenerations: 1, signer: fw.makeSigner(), promotionRule: fw.meetsPromotionRule, dataSource: 'LIVE',
  });
  const replay = fw.verifyReplayBundle(result.replayBundle, {
    pinnedGateFingerprint: fw.gateFingerprint(fw.meetsPromotionRule),
  });
  assert.equal(replay.pass, true);
  writeFileSync(out, JSON.stringify({ parent: revisions[0], head: revisions[1], measurements,
    replay, replayBundle: result.replayBundle, finalPolicy: result.finalPolicy }, null, 2));
  console.log(JSON.stringify({ replay, promotions: result.promotions.length }));
} finally { git('switch', '--detach', revisions[1]); }
