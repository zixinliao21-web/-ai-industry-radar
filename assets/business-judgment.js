'use strict';
(() => {
  const byId = id => document.getElementById(id);
  const status = byId('business-status');
  if (!status) return;
  const key = 'velnar-business-judgment-read-v1';
  const progressKey = 'velnar-business-judgment-progress-v1';
  const badgeText = id => id.slice(6).replace(/^0+(?=\d{2})/,'');
  function progress() { try { return JSON.parse(localStorage.getItem(progressKey) || 'null'); } catch { return null; } }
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
      details.className = 'question';
      const dl = node('dl');
      for (const row of block.rows) dl.append(node('dt', row.label), node('dd', row.text));
      details.append(node('summary', block.title), dl);
      return details;
    }
    throw Error('未知正文格式');
  }
  const sortedItems = items => [...items].sort((a,b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id, undefined, {numeric:true}));
  function badge(id) {
    const b = node('div', badgeText(id));
    b.className = 'grade A';
    b.setAttribute('aria-label', '第 ' + badgeText(id) + ' 期');
    return b;
  }
  function directory(items, updatedAt) {
    const updated = byId('updated');
    updated.textContent = 'Updated ' + updatedAt;
    const sorted = sortedItems(items);
    window.__velnarBusinessContinue = () => {
      const p = progress();
      const item = p && sorted.find(x => x.id === p.id);
      if (!item || readSet().has(item.id) || !Number.isFinite(p.progress) || p.progress < .04 || p.progress >= .97) return null;
      return {id:item.id, title:item.title, progress:p.progress};
    };
    function render() {
      const read = readSet(), unread = sorted.filter(x => !read.has(x.id)), reviewed = sorted.filter(x => read.has(x.id));
      for (const [name,entries] of [['unread',unread],['read',reviewed]]) {
        const root = byId('business-' + name);
        byId('business-' + name + '-count').textContent = entries.length + ' 条';
        root.replaceChildren();
        for (const item of entries) {
          const a = node('a'), wrap = node('div'), content = node('div');
          a.className = 'item';
          a.href = goTo(item.id);
          a.setAttribute('aria-label','阅读 ' + item.title);
          wrap.className = 'grade-wrap';wrap.append(badge(item.id));
          content.className = 'content';
          const title = node('div',item.title), meta = node('div'), theme = node('span',item.topic);
          title.className = 'title';meta.className = 'meta';theme.className = 'theme';
          for(const [i,part] of [node('span',item.date),theme,node('span',item.id)].entries()){
            if(i){const dot=node('span','·');dot.className='sep';meta.append(dot);}
            meta.append(part);
          }
          const arrow = node('div', '›');arrow.className = 'arrow';arrow.setAttribute('aria-hidden','true');
          content.append(title,meta);a.append(wrap,content,arrow);root.append(a);
        }
        if (!entries.length) {
          const message = node('div', name === 'read' ? '暂无已读' : '暂无未读');
          message.className = 'empty';root.append(message);
        }
      }
      const stats = byId('stats');
      stats.replaceChildren();
      for(const [label, n, target, aria] of [['Unread',unread.length,'#unreadSection','跳到未读目录'],['Reviewed',reviewed.length,'#readSection','跳到已读目录'],['Archive',items.length]]){
        const box=node(target?'a':'div'), name=node('div',label), value=node('div',String(n));
        box.className=target?'stat stat-link':'stat';name.className='stat-label';value.className='stat-value';
        if(target){box.href=target;box.setAttribute('aria-label',aria);}
        box.append(name,value);stats.append(box);
      }
      window.dispatchEvent(new Event('velnar:business-catalogue'));
    }
    render();
    window.addEventListener('pageshow', render);
    window.addEventListener('storage', e => { if (e.key === key || e.key === progressKey || e.key === null) render(); });
  }
  function reader(items) {
    const params = new URLSearchParams(location.search), id = params.get('id');
    const item = validId(id) ? items.find(x => x.id === id) : null;
    if (!item) throw Error('这篇文章不存在');
    const root = byId('business-body'), heading = node('h1', item.title);
    heading.id = 'article-title';
    const head=node('header'), kicker=node('div'), meta=node('span',item.date), topic=node('span',item.topic), deck=node('p',item.summary);
    head.className='hero-block';kicker.className='kicker';meta.className='meta';topic.className='theme';deck.className='deck';
    kicker.append(badge(item.id),meta,topic);head.append(kicker,heading,deck);root.replaceChildren(head);
    const toc=byId('toc');const headings=[];
    function addSection(title) {
      const sect=node('section'), copy=node('div');
      sect.className='section deep-read-body';copy.className='body business-copy';
      if(title){
        sect.id='business-section-'+(headings.length+1);
        sect.append(title);
        const a=node('a',title.textContent);a.className='toc-link';a.href='#'+sect.id;toc.append(a);
        headings.push({sect,a});
      }
      sect.append(copy);root.append(sect);return copy;
    }
    let copy;
    for(const block of item.blocks){
      const el=renderBlock(block);
      if(block.type==='heading')copy=addSection(el);else {if(!copy)copy=addSection();copy.append(el);}
    }
    byId('tocShell').classList.toggle('visible',headings.length>1);
    root.hidden = false;
    document.title = item.title + ' · 商业判断 · VELNAR Research';
    const sorted=sortedItems(items), at=sorted.findIndex(x=>x.id===id), nav=byId('archiveNav');
    if(sorted.length>1)for(const [label,neighbor] of [['← 较新一篇',sorted[at-1]],['较早一篇 →',sorted[at+1]]]){
      const link=node(neighbor?'a':'div');link.className='archive-link'+(neighbor?'':' empty');
      if(neighbor){
        link.href=goTo(neighbor.id);
        for(const [cls,value] of [['archive-label',label],['archive-title',neighbor.title],['archive-meta',neighbor.date]]){const e=node('div',value);e.className=cls;link.append(e);}
      } nav.append(link);
    }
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
    reflect();button.hidden = false;
    const top=byId('toTop'),bar=byId('progressBar');
    let frame=0,timer=0,moved=false;
    function measure(){return Math.max(0,Math.min(1,window.scrollY / Math.max(1,document.documentElement.scrollHeight-innerHeight)));}
    function update() {
      frame=0;bar.style.transform='scaleX('+measure()+')';top.classList.toggle('visible',window.scrollY>550);
      let active=headings[0];
      for(const h of headings){if(h.sect.getBoundingClientRect().top<=150)active=h;}
      for(const h of headings)h.a.classList.toggle('active',h===active);
    }
    function save(){
      if(!moved)return;
      if(measure()<.04)return;
      try{localStorage.setItem(progressKey,JSON.stringify({id,progress:measure()}));}catch{}
    }
    window.addEventListener('scroll',()=>{moved=true;if(!frame)frame=requestAnimationFrame(update);clearTimeout(timer);timer=setTimeout(save,160);},{passive:true});
    window.addEventListener('pagehide',save);
    top.addEventListener('click',()=>window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'}));
    const previous=progress();
    if(params.get('resume')==='1'&&previous?.id===id&&Number.isFinite(previous.progress))requestAnimationFrame(()=>{
      window.scrollTo({top:(document.documentElement.scrollHeight-innerHeight)*Math.max(0,Math.min(1,previous.progress)),behavior:'instant'});update();
    });
    update();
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
      if (byId('business-directory')) directory(data.items,data.updated_at); else reader(data.items);
      status.textContent = '';status.hidden = true;
    } catch (err) { status.textContent = err.message || '文章暂不可用'; }
  }
  boot();
})();
