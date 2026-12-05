'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const status = byId('business-status');
  if (!status) return;
  const key = 'velnar-business-judgment-read-v1';
  const validId = id => typeof id === 'string' && /^issue-\d{3,}$/.test(id);
  const goTo = id => './business-article.html?id=' + encodeURIComponent(id);
  const node = (tag, text) => {
    const value = document.createElement(tag);
    if (text !== undefined) value.textContent = text;
    return value;
  };
  function readSet() {
    try {
      const values = JSON.parse(localStorage.getItem(key) || '[]');
      return new Set(Array.isArray(values) ? values.filter(validId) : []);
    } catch { return new Set(); }
  }
  function inline(parent, runs) {
    for (const run of runs) {
      if (run.href) {
        let url;
        try { url = new URL(run.href); } catch { url = null; }
        if (url?.protocol === 'https:') {
          const a = node('a', run.text);
          a.href = url.href;
          parent.append(a);
          continue;
        }
      }
      parent.append(run.strong ? node('strong', run.text) : document.createTextNode(run.text));
    }
    return parent;
  }
  function renderBlock(block) {
    if (block.type === 'heading' || block.type === 'paragraph' || block.type === 'quote')
      return inline(node({heading:'h2',paragraph:'p',quote:'blockquote'}[block.type]), block.runs);
    if (block.type === 'ordered_list' || block.type === 'list') {
      const list = node(block.type === 'ordered_list' ? 'ol' : 'ul');
      list.append(...block.items.map(runs => inline(node('li'), runs)));
      return list;
    }
    if (block.type === 'decision_card') {
      const details = node('details');
      details.className = 'trial';
      const dl = node('dl');
      for (const row of block.rows) dl.append(node('dt', row.label), node('dd', row.text));
      details.append(node('summary', block.title), dl);
      return details;
    }
    throw Error('未知正文格式');
  }
  function directory(items) {
    function render() {
      const read = readSet(), sorted = [...items].sort((a,b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, undefined, {numeric:true}));
      for (const [name,entries] of [['unread', sorted.filter(x => !read.has(x.id))], ['read', sorted.filter(x => read.has(x.id))]]) {
        const root = byId('business-' + name);
        byId('business-' + name + '-count').textContent = '· ' + entries.length + ' 篇';
        root.replaceChildren();
        for (const item of entries) {
          const a = node('a'), content = node('div'), meta = node('div', item.date + ' · ' + item.topic);
          a.className = 'entry';
          a.href = goTo(item.id);
          meta.className = 'entry-meta';
          const arrow = node('span', '›');
          arrow.className = 'entry-arrow';
          arrow.setAttribute('aria-hidden','true');
          content.append(meta,node('h3',item.title),node('p',item.summary));
          a.append(content,arrow);
          root.append(a);
        }
        if (!entries.length) {
          const message = node('p', name === 'read' ? '暂无已读文章' : '暂无未读文章');
          message.className = 'status';
          root.append(message);
        }
      }
    }
    render();
    window.addEventListener('pageshow', render);
    window.addEventListener('storage', e => { if (e.key === key || e.key === null) render(); });
  }
  function reader(items) {
    const id = new URLSearchParams(location.search).get('id');
    const item = validId(id) ? items.find(x => x.id === id) : null;
    if (!item) throw Error('这篇文章不存在');
    const root = byId('business-body'), heading = node('h1', item.title);
    heading.id = 'article-title';
    const meta = node('div', item.date + ' · ' + item.topic);
    meta.className = 'issue';
    root.replaceChildren(meta, heading, ...item.blocks.map(renderBlock));
    root.hidden = false;
    document.title = item.title + ' · 商业判断 · VELNAR Research';
    const button = byId('business-mark-read');
    let marked = readSet().has(id);
    function reflect() { button.textContent = marked ? '标记未读' : '标记已读'; }
    button.addEventListener('click', () => {
      const values = readSet();
      marked = !marked;
      if (marked) values.add(id); else values.delete(id);
      try { localStorage.setItem(key, JSON.stringify([...values])); } catch {}
      reflect();
    });
    window.addEventListener('storage', e => { if (e.key === key || e.key === null) { marked = readSet().has(id); reflect(); } });
    reflect();
    button.hidden = false;
  }
  function redirectLegacyLink() {
    if (!byId('business-directory') || location.hash !== '#issue-001') return false;
    location.replace(goTo('issue-001'));
    return true;
  }
  window.addEventListener('hashchange', redirectLegacyLink);
  async function boot() {
    if (redirectLegacyLink()) return;
    try {
      const result = await fetch('./business-judgment.json', {cache:'no-store'});
      if (!result.ok) throw Error('目录暂不可用');
      const data = await result.json();
      if (data.schema_version !== '1.0' || data.collection !== 'business_judgment' ||
        !Array.isArray(data.items) || data.items.some(item => !validId(item?.id))) throw Error('目录格式错误');
      if (byId('business-directory')) directory(data.items); else reader(data.items);
      status.textContent = '';
    } catch (err) { status.textContent = err.message || '文章暂不可用'; }
  }
  boot();
})();
