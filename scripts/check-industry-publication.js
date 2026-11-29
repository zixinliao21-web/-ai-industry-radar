#!/usr/bin/env node
'use strict';

const {execFileSync} = require('node:child_process');
const path = require('node:path');
const {checkCandidate} = require('./promote-publication');

const root = path.resolve(__dirname, '..');
const manifestPath = 'news-index.json';
const statusPath = 'release-status.json';
const shaPattern = /^[0-9a-f]{40}$/;

function git(...args) {
  return execFileSync('git', args, {cwd: root, stdio: ['ignore', 'pipe', 'pipe']});
}

function indexedSegment(deployed, manifestBytes, id) {
  const manifest = JSON.parse(manifestBytes);
  let match;
  for (const descriptor of manifest.segments) {
    if (!/^news-index-segments\/segment-\d{4}\.json$/.test(descriptor.path)) {
      throw new Error('Invalid Industry segment path in deployed manifest');
    }
    const bytes = git('show', deployed + ':' + descriptor.path);
    const segment = JSON.parse(bytes);
    for (const meta of segment.items) {
      if (meta.id !== id) continue;
      if (match) throw new Error('Duplicate deployed Industry index entry: ' + id);
      match = {path: descriptor.path, bytes};
    }
  }
  if (!match) throw new Error('Article absent from deployed Industry index: ' + id);
  return match;
}

async function liveBytes(base, file) {
  const url = new URL(file, base);
  url.searchParams.set('publication_check', String(Date.now()));
  const response = await fetch(url, {
    cache: 'no-store', headers: {'cache-control': 'no-cache'}, signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error(file + ': HTTP ' + response.status);
  return Buffer.from(await response.arrayBuffer());
}

async function main([candidate, deployed, ...extra]) {
  if (!shaPattern.test(candidate || '') || !shaPattern.test(deployed || '') || extra.length) {
    throw new Error('Usage: node scripts/check-industry-publication.js <candidate-sha> <deployed-sha>');
  }
  const parent = git('rev-parse', candidate + '^').toString().trim();
  checkCandidate('radar/publish-verification', parent, candidate);
  const added = git('diff', '--no-renames', '--diff-filter=A', '--name-only', parent, candidate,
    '--', 'news-items/').toString().trim().split('\n');
  if (added.length !== 1 || !/^news-items\/[A-Za-z0-9][A-Za-z0-9_-]*\.json$/.test(added[0])) {
    throw new Error('Pilot expects exactly one new Industry article');
  }
  const articlePath = added[0];
  const frozen = git('show', candidate + ':' + articlePath);
  const {id, article_text: body} = JSON.parse(frozen);
  if (articlePath !== 'news-items/' + id + '.json' || typeof body !== 'string' || !body.trim()) {
    throw new Error('Candidate article ID or canonical body is invalid');
  }
  console.log(JSON.stringify({status: 'RECEIVED', article_id: id, candidate_sha: candidate, article_path: articlePath}));

  try {
    git('merge-base', '--is-ancestor', candidate, deployed);
  } catch (error) {
    if (error.status === 1) throw new Error('Candidate is not in the independently identified deployment');
    throw error;
  }
  if (!git('show', deployed + ':' + articlePath).equals(frozen)) {
    throw new Error('Deployed Git article differs from the frozen candidate');
  }
  const manifest = git('show', deployed + ':' + manifestPath);
  const segment = indexedSegment(deployed, manifest, id);
  const base = (process.env.RADAR_BASE_URL || 'https://zixinliao21-web.github.io/-ai-industry-radar/').replace(/\/?$/, '/');
  async function checkRelease() {
    const release = JSON.parse(await liveBytes(base, statusPath));
    if (release.status !== 'healthy' || release.validation?.passed !== true ||
        release.last_release?.validated !== true || release.last_release.commit !== deployed) {
      throw new Error('Expected validated Pages deployment ' + deployed + ', observed ' +
        (release.last_release?.commit || 'unknown'));
    }
  }
  await checkRelease();
  const files = [[manifestPath, manifest], [segment.path, segment.bytes], [articlePath, frozen]];
  await Promise.all(files.map(async ([file, expected]) => {
    if (!(await liveBytes(base, file)).equals(expected)) throw new Error(file + ': live bytes differ from Git');
  }));
  await checkRelease();
  console.log(JSON.stringify({status: 'LIVE_VERIFIED', article_id: id, candidate_sha: candidate,
    deployed_sha: deployed, verified_files: files.map(([file]) => file)}));
}

main(process.argv.slice(2)).catch(error => {
  console.error(JSON.stringify({status: 'UNVERIFIED', detail: error.message}));
  process.exitCode = 1;
});
