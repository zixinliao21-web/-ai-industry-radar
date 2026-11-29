'use strict';
const assert = require('node:assert/strict');
const {test} = require('node:test');
const {MANIFEST, validateEngineering} = require('./validate-engineering');
const {resolveDeployment, verifyEngineering} = require('./check-engineering-live');

const segment = 'engineering-index-segments/segment-0001.json';
const item = 'engineering-items/fixture.json';
const release = 'release-status.json';
const sha = '1'.repeat(40);
const laterSha = '2'.repeat(40);
const meta = {id: 'fixture', title: 'Fixture', date: '2026-11-26', grade: 'A', topic: 'architecture'};
const data = {
  [MANIFEST]: {schema_version: '1.0', collection: 'agent_engineering', storage: 'segmented_index',
    updated_at: meta.date, item_count: 1, segments: [{id: '0001', path: segment, count: 1, sealed: false}]},
  [segment]: {schema_version: '1.0', segment: '0001', items: [meta]},
  [item]: {...meta, article_text: '# Fixture\n\n## Mechanism\nObserve state and then reconcile.',
    sources: [{title: 'Primary source', url: 'https://example.com'}],
    evidence_maturity: 'EXPERIMENTAL', quality_score: {total: 75, evidence: 18},
    explanation: {figures: [{title: 'Flow', caption: 'Hypothetical', after: 'Mechanism',
      steps: [{label: 'Read', detail: 'Read state', warn: false}]}],
    examples: [{title: 'Example', text: 'A worked example.', after: 'Mechanism'}]}}
};
const releaseStatus = {status: 'healthy', validation: {passed: true}, last_release: {commit: sha, validated: true},
  collections: {agent_engineering: {status: 'healthy', item_count: 1, segment_count: 1,
    last_update: meta.date, storage: 'segmented_index'}}};
const bytes = json => Buffer.from(JSON.stringify(json));

function validate(files) {
  const errors = [];
  const result = validateEngineering(file => files[file], message => errors.push(message));
  return {result, errors};
}

async function verify(change, overrides) {
  const live = structuredClone({...data, [release]: releaseStatus});
  if (change) change(live);
  return verifyEngineering({
    expectedSha: sha, checkoutSha: sha,
    readCanonical: (_, file) => Object.hasOwn(data, file) ? bytes(data[file]) : null,
    async readLive(file) {
      if (!Object.hasOwn(live, file)) throw Object.assign(new Error('HTTP 404'), {status: 'FAILED'});
      return Buffer.isBuffer(live[file]) ? live[file] : bytes(live[file]);
    }, ...overrides
  });
}

test('exact deployed SHA and every referenced file verified', async () => {
  const report = await verify();
  assert.equal(report.status, 'SUCCESS');
  assert.equal(report.canonical_match, 'SUCCESS');
  assert.equal(report.live_manifest.latest_item.figures, 1);
  assert.equal(report.live_manifest.latest_item.examples, 1);
  assert.deepEqual(report.verified_files, [segment, MANIFEST, item].sort());
});

for (const [name, change, error] of [
  ['missing manifest', f => delete f[MANIFEST], /missing or invalid manifest/],
  ['bad segment path', f => { f[MANIFEST].segments[0].id = 'abcd'; }, /invalid segment descriptor/],
  ['missing segment', f => delete f[segment], /missing or invalid segment/],
  ['segment count differs', f => { f[MANIFEST].segments[0].count = 2; }, /segment item count mismatch/],
  ['manifest total differs', f => { f[MANIFEST].item_count = 2; }, /manifest item count mismatch/],
  ['duplicate article ID', f => f[segment].items.push(meta), /duplicate article ID/],
  ['missing article', f => delete f[item], /missing or invalid article JSON/],
  ['incomplete body', f => { f[item].article_text = '# Fixture\n\n## Mechanism'; }, /article_text is incomplete/],
  ['figure steps missing', f => { f[item].explanation.figures[0].steps = []; }, /\.steps must contain/],
  ['figure points to absent heading', f => { f[item].explanation.figures[0].after = 'Missing'; }, /requires title and after/],
  ['figure invalid warn', f => { f[item].explanation.figures[0].steps[0].warn = 'true'; }, /boolean warn/],
  ['figure missing detail', f => { delete f[item].explanation.figures[0].steps[0].detail; }, /requires label, detail/],
  ['figure missing label', f => { delete f[item].explanation.figures[0].steps[0].label; }, /requires label, detail/],
  ['example missing title', f => { delete f[item].explanation.examples[0].title; }, /requires title and after/],
  ['example missing text', f => { delete f[item].explanation.examples[0].text; }, /\.text is required/],
  ['example points to absent heading', f => { f[item].explanation.examples[0].after = 'Missing'; }, /requires title and after/]
]) {
  test(name, () => {
    const files = structuredClone(data);
    change(files);
    assert.match(validate(files).errors.join('\n'), error);
  });
}

for (const file of [MANIFEST, segment, item]) {
  test('Pages 404 identifies ' + file, async () => {
    const report = await verify(f => delete f[file]);
    assert.equal(report.status, 'FAILED');
    assert(report.issues.some(issue => issue.stage === 'pages' && issue.file === file && issue.detail === 'HTTP 404'));
  });
}

test('legacy canonical article may omit optional explanation', () => {
  const files = structuredClone(data);
  delete files[item].explanation;
  assert.deepEqual(validate(files).errors, []);
});
test('incomplete production article is flagged independently of byte mismatch', async () => {
  const result = await verify(f => { f[item].article_text = '# Fixture'; });
  assert.equal(result.status, 'FAILED');
  assert(result.issues.some(issue => issue.stage === 'live-structure' && issue.detail.includes('article_text')));
});
test('malformed production article JSON is a failure', async () => {
  const report = await verify(f => { f[item] = Buffer.from('{oops'); });
  assert.equal(report.status, 'FAILED');
  assert(report.issues.some(issue => issue.file === item && issue.detail === 'invalid JSON'));
});
test('schema-valid production content still fails when canonical bytes differ', async () => {
  const report = await verify(f => { f[item].article_text += ' The rest was changed.'; });
  assert.equal(report.status, 'FAILED');
  assert.equal(report.canonical_match, 'FAILED');
  assert(report.issues.some(issue => issue.stage === 'canonical-comparison' && issue.file === item));
});
test('release SHA mismatch fails despite matching collection JSON', async () => {
  const report = await verify(f => { f[release].last_release.commit = laterSha; });
  assert.equal(report.status, 'FAILED');
  assert.equal(report.canonical_match, 'SUCCESS');
  assert(report.issues.some(issue => issue.detail === 'deployment SHA mismatch'));
});
test('valid public Release Status alone cannot supply an expected SHA', async () => {
  const report = await verify(null, {expectedSha: undefined, async resolveExpected() { throw new Error('HTTP 403'); }});
  assert.equal(report.status, 'UNKNOWN');
  assert.equal(report.expected_sha, null);
  assert.equal(report.live_sha, sha);
  assert.equal(report.issues[0].stage, 'deployment-evidence');
});
test('network failure for an article yields UNKNOWN with an exact location', async () => {
  const report = await verify(null, {async readLive(file) {
    if (file === item) throw new Error('DNS blocked');
    return bytes(file === release ? releaseStatus : data[file]);
  }});
  assert.equal(report.status, 'UNKNOWN');
  assert.equal(report.article_check, 'UNKNOWN');
  assert(report.issues.some(issue => issue.stage === 'pages' && issue.file === item));
});
test('empty archive reports article checks as NOT_APPLICABLE', async () => {
  const empty = {...data[MANIFEST], item_count: 0, segments: [], updated_at: null};
  const emptyRelease = {...releaseStatus, collections: {agent_engineering:
    {status: 'healthy', storage: 'segmented_index', item_count: 0, segment_count: 0, last_update: null}}};
  const report = await verify(null, {readCanonical: () => bytes(empty),
    async readLive(file) { return bytes(file === release ? emptyRelease : empty); }});
  assert.equal(report.status, 'SUCCESS');
  assert.equal(report.article_check, 'NOT_APPLICABLE');
});
test('schedule resolves latest successful production deployment and reads that Git SHA', async () => {
  const accessed = [];
  const report = await verify(null, {expectedSha: undefined, checkoutSha: laterSha,
    resolveExpected() { return resolveDeployment(async endpoint =>
      endpoint.includes('/statuses') ? [{environment: 'github-pages', state: 'success'}] :
        [{id: 42, environment: 'github-pages', ref: 'main', sha}]); },
    readCanonical(commit, file) { accessed.push(commit); return bytes(data[file]); }
  });
  assert.equal(report.status, 'SUCCESS');
  assert.equal(report.deployment_id, 42);
  assert.equal(report.expected_sha, sha);
  assert.deepEqual(new Set(accessed), new Set([laterSha, sha]));
});
test('an in-progress production deployment yields no trusted SHA', async () => {
  await assert.rejects(resolveDeployment(async endpoint =>
    endpoint.includes('/statuses') ? [{environment: 'github-pages', state: 'in_progress'}] :
      [{id: 42, environment: 'github-pages', ref: 'main', sha}]), /in_progress/);
});
