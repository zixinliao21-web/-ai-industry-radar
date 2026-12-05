'use strict';
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = x => typeof x === 'string' && x.trim().length > 0;
const calendarDate = x => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const time = Date.parse(x);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === x;
};
const safeLink = x => {
  if (typeof x !== 'string') return false;
  try { const url = new URL(x); return url.protocol === 'https:' && !url.username && !url.password; }
  catch { return false; }
};
const runList = x => Array.isArray(x) && x.length > 0 &&
  x.every(r => record(r) && typeof r.text === 'string' &&
      (!Object.hasOwn(r,'href') || safeLink(r.href)) &&
      (!Object.hasOwn(r,'strong') || typeof r.strong === 'boolean')) &&
  x.some(r => text(r.text));
function validBlock(b) {
  if (!record(b)) return false;
  if (['heading','paragraph','quote'].includes(b.type)) return runList(b.runs);
  if (['list','ordered_list'].includes(b.type)) return Array.isArray(b.items) && b.items.length > 0 && b.items.every(runList);
  if (b.type === 'decision_card') return text(b.title) && Array.isArray(b.rows) && b.rows.length > 0 &&
    b.rows.every(r => record(r) && text(r.label) && text(r.text));
  return false;
}
function validateBusiness(data, fail) {
  if (!record(data) || data.schema_version !== '1.0' || data.collection !== 'business_judgment' ||
      typeof data.updated_at !== 'string' || !Number.isFinite(Date.parse(data.updated_at)) ||
      !Array.isArray(data.items) || !data.items.length) {
    fail('invalid or empty manifest');
    return {count:0,updated_at:null};
  }
  const seen = new Set();
  for (const item of data.items) {
    if (!record(item) || typeof item.id !== 'string' || !/^issue-\d{3,}$/.test(item.id) ||
        seen.has(item.id) || !calendarDate(item.date) || !text(item.title) || !text(item.topic) || !text(item.summary) ||
        !Array.isArray(item.blocks) || !item.blocks.every(validBlock) ||
        !item.blocks.some(b => b.type === 'paragraph') || !item.blocks.some(b => b.type === 'heading')) {
      fail('invalid article or duplicate ID: ' + (item?.id || '(missing)'));
    }
    seen.add(item?.id);
  }
  return {count:data.items.length,updated_at:data.updated_at};
}
module.exports = {validateBusiness};
