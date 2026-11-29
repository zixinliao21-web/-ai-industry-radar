#!/usr/bin/env node
'use strict';

const {execFileSync} = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const {MANIFEST, validateEngineering} = require('./validate-engineering');

const root = path.join(__dirname, '..');
const SHA = /^[0-9a-f]{40}$/;
const isSha = value => typeof value === 'string' && SHA.test(value);
const RELEASE = 'release-status.json';
const collection = 'agent_engineering';

class ReadFailure extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function fetchBytes(url, headers) {
  const response = await fetch(url, {
    headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    throw new ReadFailure(response.status === 404 || response.status === 410 ? 'FAILED' : 'UNKNOWN',
      'HTTP ' + response.status);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function resolveDeployment(api) {
  const environment = 'github-pages';
  const deployments = await api('deployments?environment=github-pages&per_page=12');
  if (!Array.isArray(deployments)) throw new Error('invalid GitHub deployment list');
  for (const deployment of deployments) {
    if (deployment?.environment !== environment || deployment.ref !== 'main') continue;
    if (!Number.isSafeInteger(deployment.id) || !isSha(deployment.sha)) {
      throw new Error('invalid GitHub deployment identity');
    }
    const statuses = await api(`deployments/${deployment.id}/statuses?per_page=1`);
    const latest = Array.isArray(statuses) && statuses[0];
    if (latest?.environment !== environment) throw new Error('missing current GitHub deployment status');
    if (latest.state === 'success') {
      return {sha: deployment.sha, source: 'github-pages-deployment', deployment_id: deployment.id};
    }
    if (!['failure', 'error', 'inactive'].includes(latest.state)) {
      throw new Error('GitHub Pages deployment ' + deployment.id + ' is ' + (latest.state || 'unknown'));
    }
  }
  throw new Error('no successful main deployment found in recent GitHub Pages records');
}

function inspectCanonical(sha, readCanonical, issue) {
  const files = new Map();
  const errors = [];
  let unavailable = false;
  const summary = validateEngineering(file => {
    try {
      const bytes = readCanonical(sha, file);
      if (bytes === null) throw new Error('file missing from Git tree');
      const json = JSON.parse(bytes.toString('utf8'));
      files.set(file, bytes);
      return json;
    } catch (error) {
      const status = error instanceof ReadFailure ? error.status : 'FAILED';
      if (status === 'UNKNOWN') unavailable = true;
      issue(status, 'canonical', file, error.message);
      return null;
    }
  }, message => errors.push(message));
  if (!unavailable) for (const message of errors) issue('FAILED', 'canonical', null, message);
  return {files, summary};
}

async function verifyEngineering({expectedSha, checkoutSha, resolveExpected, readCanonical, readLive}) {
  const report = {schema_version: '1.0', collection, status: 'UNKNOWN', checkout_sha: checkoutSha,
    expected_sha: null, expected_source: null, deployment_id: null, live_sha: null,
    canonical_manifest: null, checkout_manifest: null, live_manifest: null,
    article_check: 'NOT_APPLICABLE', canonical_match: 'NOT_APPLICABLE', verified_files: [], issues: []};
  const issue = (status, stage, file, detail) => report.issues.push({status, stage, file, detail});
  const finish = () => {
    report.status = report.issues.some(entry => entry.status === 'FAILED') ? 'FAILED' :
      report.issues.length ? 'UNKNOWN' : 'SUCCESS';
    return report;
  };
  async function liveFile(file) {
    try {
      const bytes = await readLive(file);
      try {
        return {bytes, json: JSON.parse(bytes.toString('utf8'))};
      } catch {
        issue('FAILED', 'pages', file, 'invalid JSON');
      }
    } catch (error) {
      const detail = error.cause?.code ? error.message + ' (' + error.cause.code + ')' : error.message;
      issue(error.status || 'UNKNOWN', 'pages', file, detail);
    }
    return null;
  }

  try {
    const proof = expectedSha === undefined ? await resolveExpected() : {sha: expectedSha, source: 'explicit-sha'};
    if (!isSha(proof?.sha)) throw new Error('no valid independent expected deployment SHA');
    report.expected_sha = proof.sha;
    report.expected_source = proof.source;
    report.deployment_id = proof.deployment_id ?? null;
  } catch (error) {
    issue('UNKNOWN', 'deployment-evidence', null, error.message);
  }

  const release = await liveFile(RELEASE);
  if (release) {
    report.live_sha = release.json?.last_release?.commit ?? null;
    if (release.json?.status !== 'healthy' || release.json.validation?.passed !== true ||
        release.json.last_release?.validated !== true || !isSha(report.live_sha)) {
      issue('FAILED', 'release-status', RELEASE, 'missing healthy, validated deployment identity');
    } else if (report.expected_sha && report.live_sha !== report.expected_sha) {
      issue('FAILED', 'release-status', RELEASE, 'deployment SHA mismatch');
    }
  }

  if (!isSha(checkoutSha)) {
    issue('UNKNOWN', 'canonical', MANIFEST, 'checkout SHA is unavailable');
    return finish();
  }
  const checkout = inspectCanonical(checkoutSha, readCanonical, issue);
  report.checkout_manifest = checkout.summary;
  if (!report.expected_sha) return finish();
  const canonical = report.expected_sha === checkoutSha ? checkout :
    inspectCanonical(report.expected_sha, readCanonical, issue);
  report.canonical_manifest = canonical.summary;
  if (report.issues.some(entry => entry.stage === 'canonical')) return finish();

  const live = new Map();
  const files = [...canonical.files.keys()];
  const contentStart = report.issues.length;
  for (let offset = 0; offset < files.length; offset += 8) {
    await Promise.all(files.slice(offset, offset + 8).map(async file => {
      const actual = await liveFile(file);
      if (!actual) return;
      live.set(file, actual.json);
      if (canonical.files.get(file).equals(actual.bytes)) report.verified_files.push(file);
      else issue('FAILED', 'canonical-comparison', file, 'Pages bytes differ from the deployed Git commit');
    }));
  }
  report.verified_files.sort();
  if (live.size === files.length) {
    report.live_manifest = validateEngineering(file => live.get(file), message =>
      issue('FAILED', 'live-structure', null, message));
  }
  const statusSince = issues => issues.some(entry => entry.status === 'FAILED') ? 'FAILED' :
    issues.length ? 'UNKNOWN' : 'SUCCESS';
  const contentIssues = report.issues.slice(contentStart);
  report.canonical_match = statusSince(contentIssues);
  if (canonical.summary.count > 0) {
    report.article_check = statusSince(contentIssues.filter(entry =>
      entry.file?.startsWith('engineering-items/') || entry.stage === 'live-structure'));
  }
  if (release) {
    const info = release.json?.collections?.[collection];
    if (info?.status !== 'healthy' || info.storage !== 'segmented_index' ||
        info.item_count !== canonical.summary.count || info.segment_count !== canonical.summary.segments.length ||
        info.last_update !== canonical.summary.updated_at) {
      issue('FAILED', 'release-status', RELEASE, 'Agent Engineering metadata differs from canonical manifest');
    }
    const end = await liveFile(RELEASE);
    if (end && end.json?.last_release?.commit !== report.live_sha) {
      issue('FAILED', 'release-status', RELEASE, 'deployment changed during verification');
    }
  }
  return finish();
}

async function runEngineeringCheck({base, expectedSha, reportPath}) {
  const checkoutSha = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: root, encoding: 'utf8'}).trim();
  const report = await verifyEngineering({
    expectedSha, checkoutSha,
    readCanonical(sha, file) {
      let result;
      try {
        result = execFileSync('git', ['ls-tree', sha, '--', file],
          {cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
      } catch {
        throw new ReadFailure('UNKNOWN', 'cannot read Git tree at ' + sha);
      }
      if (!/^100644 blob [0-9a-f]+\t/.test(result)) return null;
      return execFileSync('git', ['show', sha + ':' + file], {cwd: root});
    },
    readLive(file) {
      const url = new URL(file, base);
      url.searchParams.set('engineering_verify', String(Date.now()));
      return fetchBytes(url, {'cache-control': 'no-cache'});
    },
    resolveExpected() {
      const repo = process.env.GITHUB_REPOSITORY;
      const token = process.env.ENGINEERING_DEPLOYMENT_TOKEN;
      if (!repo || !token) throw new Error('GitHub repository deployment evidence is unavailable');
      const url = (process.env.GITHUB_API_URL || 'https://api.github.com') + '/repos/' + repo + '/';
      return resolveDeployment(async endpoint => JSON.parse((await fetchBytes(url + endpoint,
        {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json'})).toString('utf8')));
    }
  });
  const output = JSON.stringify(report, null, 2) + '\n';
  if (reportPath) fs.writeFileSync(reportPath, output);
  console.log('Agent Engineering live verification: ' + output);
  return report;
}

module.exports = {verifyEngineering, resolveDeployment, runEngineeringCheck};

if (require.main === module) {
  const base = (process.env.RADAR_BASE_URL || 'https://zixinliao21-web.github.io/-ai-industry-radar/').replace(/\/?$/, '/');
  runEngineeringCheck({base, expectedSha: process.env.DEPLOYED_SHA || undefined,
    reportPath: process.env.ENGINEERING_HEALTH_REPORT}).then(report => {
    if (report.status !== 'SUCCESS') process.exitCode = 1;
  }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
