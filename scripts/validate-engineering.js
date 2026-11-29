#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const MANIFEST = 'engineering-index.json';
const topics = new Set(['architecture', 'memory-context', 'knowledge-data',
  'evaluation-reliability', 'development', 'infrastructure']);
const thresholds = {S: [85, 20], A: [70, 15], B: [55, 10]};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = value => typeof value === 'string' && value.trim() !== '';

function bodyHeadings(body, fail) {
  const sections = new Set();
  let fenced = false;
  let hasContent = false;
  let inSection = false;
  let emptyFinalSection = false;
  if (text(body)) {
    for (const line of body.split(/\r?\n/)) {
      if (line.startsWith('```')) fenced = !fenced;
      else if (!fenced) {
        const heading = /^(#{1,3})\s+(.+)$/.exec(line);
        if (heading) {
          inSection = heading[1].length > 1;
          if (inSection) sections.add(heading[2]);
          emptyFinalSection = inSection;
        } else if (inSection && text(line)) {
          hasContent = true;
          emptyFinalSection = false;
        }
      }
    }
  }
  if (!hasContent || emptyFinalSection || fenced) fail('article_text is incomplete: expected Markdown sections with body text and closed code blocks');
  return sections;
}

function checkExplanation(data, headings, fail) {
  if (data === undefined) return;
  if (!object(data) || (data.figures === undefined && data.examples === undefined)) {
    fail('explanation must contain figures or examples');
    return;
  }
  for (const kind of ['figures', 'examples']) {
    if (data[kind] === undefined) continue;
    const entries = data[kind];
    if (!Array.isArray(entries) || !entries.length) {
      fail('explanation.' + kind + ' must be a non-empty array');
      continue;
    }
    for (const [i, entry] of entries.entries()) {
      const name = `explanation.${kind}[${i}]`;
      if (!object(entry) || !text(entry.title) || !headings.has(entry.after)) {
        fail(name + ' requires title and after matching a body heading');
        continue;
      }
      if (kind === 'examples') {
        if (!text(entry.text)) fail(name + '.text is required');
      } else {
        if (!text(entry.caption)) fail(name + '.caption is required');
        if (!Array.isArray(entry.steps) || entry.steps.length < 1 || entry.steps.length > 12) {
          fail(name + '.steps must contain 1–12 steps');
          continue;
        }
        for (const [j, step] of entry.steps.entries()) {
          if (!object(step) || !text(step.label) || !text(step.detail) ||
              (step.warn !== undefined && typeof step.warn !== 'boolean')) {
            fail(name + `.steps[${j}] requires label, detail and optional boolean warn`);
          }
        }
      }
    }
  }
}

function validateEngineering(readJson, fail) {
  const result = {count: 0, updated_at: null, segments: [], latest_item: null};
  const manifest = readJson(MANIFEST);
  if (!object(manifest)) {
    fail(MANIFEST + ': missing or invalid manifest');
    return result;
  }
  if (manifest.schema_version !== '1.0' || manifest.collection !== 'agent_engineering' ||
      manifest.storage !== 'segmented_index' || !Number.isInteger(manifest.item_count) ||
      manifest.item_count < 0 || !Array.isArray(manifest.segments)) {
    fail(MANIFEST + ': invalid schema, count or segments');
    return result;
  }
  result.updated_at = manifest.updated_at || null;
  const ids = new Set();
  const paths = new Set();
  for (const [i, descriptor] of manifest.segments.entries()) {
    if (!object(descriptor) || typeof descriptor.id !== 'string' || !/^\d{4}$/.test(descriptor.id) ||
        descriptor.path !== `engineering-index-segments/segment-${descriptor.id}.json`) {
      fail(MANIFEST + `: invalid segment descriptor at index ${i}`);
      continue;
    }
    const file = descriptor.path;
    if (paths.has(file)) {
      fail(file + ': duplicate segment');
      continue;
    }
    paths.add(file);
    if (!Number.isInteger(descriptor.count) || descriptor.count < 0 ||
        typeof descriptor.sealed !== 'boolean' ||
        (i < manifest.segments.length - 1 && !descriptor.sealed)) {
      fail(file + ': invalid segment count or sealed flag');
    }
    const segment = readJson(file);
    if (!object(segment) || segment.schema_version !== '1.0' ||
        segment.segment !== descriptor.id || !Array.isArray(segment.items)) {
      fail(file + ': missing or invalid segment');
      continue;
    }
    result.segments.push({path: file, expected_count: descriptor.count, item_count: segment.items.length});
    if (segment.items.length !== descriptor.count) fail(file + ': segment item count mismatch');
    for (const meta of segment.items) {
      if (!object(meta) || typeof meta.id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(meta.id)) {
        fail(file + ': invalid article ID');
        continue;
      }
      if (ids.has(meta.id)) {
        fail(file + ': duplicate article ID ' + meta.id);
        continue;
      }
      ids.add(meta.id);
      const itemPath = `engineering-items/${meta.id}.json`;
      if (!Object.hasOwn(thresholds, meta.grade) || !topics.has(meta.topic) ||
          !text(meta.title) || !/^\d{4}-\d{2}-\d{2}$/.test(meta.date || '')) {
        fail(file + ': invalid article metadata for ' + meta.id);
      }
      const item = readJson(itemPath);
      if (!object(item)) {
        fail(itemPath + ': missing or invalid article JSON');
        continue;
      }
      const itemFail = message => fail(itemPath + ': ' + message);
      if (['id', 'title', 'date', 'grade', 'topic'].some(key => item[key] !== meta[key])) {
        itemFail('canonical metadata mismatch');
      }
      if (!Array.isArray(item.sources) || !item.sources.length) itemFail('canonical sources are required');
      if (!['EXPERIMENTAL', 'PRODUCTION_VALIDATED'].includes(item.evidence_maturity)) {
        itemFail('evidence is not publication eligible');
      }
      const [total, evidence] = Object.hasOwn(thresholds, meta.grade) ? thresholds[meta.grade] : thresholds.B;
      const q = item.quality_score;
      if (!q || !Number.isInteger(q.total) || q.total < total || !Number.isInteger(q.evidence) ||
          q.evidence < evidence || (meta.grade === 'S' && (!Number.isInteger(q.mechanism) || q.mechanism < 16))) {
        itemFail('grade, quality score or evidence threshold mismatch');
      }
      checkExplanation(item.explanation, bodyHeadings(item.article_text, itemFail), itemFail);
      result.count++;
      if (!result.latest_item || meta.date >= result.latest_item.date) {
        result.latest_item = {id: meta.id, path: itemPath, date: meta.date,
          figures: item.explanation?.figures?.length ?? 0, examples: item.explanation?.examples?.length ?? 0};
      }
    }
  }
  if (result.count !== manifest.item_count) fail(MANIFEST + ': manifest item count mismatch');
  return result;
}

module.exports = {MANIFEST, validateEngineering};

if (require.main === module) {
  const errors = [];
  const summary = validateEngineering(file => {
    try {
      return JSON.parse(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
    } catch (error) {
      errors.push(file + ': ' + error.message);
      return null;
    }
  }, message => errors.push(message));
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Agent Engineering canonical validation OK: ' + summary.count + ' items');
  }
}
