// تشغيل الموقع برّه Claude: كل زائر بيستخدم مفتاح Claude API بتاعه.
// المفتاح بيفضل في متصفح صاحبه، وبيتبعت لـ api.anthropic.com بس. متكتبش أي مفتاح في الملفات.
(() => {
  const API = 'https://api.anthropic.com/v1/messages';
  const MODELS = { 'claude-sonnet-5-6': 'Sonnet: جودة أعلى', 'claude-haiku-5-5': 'Haiku: أرخص بكتير' };
  const read = (s, k) => { try { return s.getItem(k) || ''; } catch { return ''; } };
  const write = (s, k, v) => { try { v ? s.setItem(k, v) : s.removeItem(k); } catch {} };
  let key = read(sessionStorage, 'company-key') || read(localStorage, 'company-key');
  let model = read(localStorage, 'company-model');
  if (!MODELS[model]) model = 'claude-sonnet-5-6';

  // نافذة المفتاح
  const box = document.createElement('dialog');
  box.innerHTML = `<form method="dialog"><h2>شغّل الموظفين</h2>
    <p>الموظفين بيشتغلوا بـ Claude، ومحتاجين مفتاح API بتاعك من <a href="https://platform.claude.com" target="_blank" rel="noopener">platform.claude.com</a>. الاستهلاك بيتحسب على رصيدك هناك.</p>
    <label for="site-key">مفتاح API</label><input id="site-key" type="password" autocomplete="off" dir="ltr" placeholder="sk-ant-...">
    <label for="site-model">النموذج</label><select id="site-model">${Object.entries(MODELS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    <label class="check"><input id="site-keep" type="checkbox"> افتكر المفتاح على الجهاز ده</label>
    <p class="small">متعلّمش عليها لو الجهاز مش بتاعك. حط حد صرف شهري على حسابك هناك.</p>
    <div><button class="go" value="ok">حفظ</button><button value="no" formnovalidate>قفل</button><button value="forget">امسح المفتاح</button></div></form>`;
  const css = document.createElement('style');
  css.textContent = `dialog{border:0;border-radius:24px;padding:22px;width:min(420px,calc(100% - 32px));background:#fbf8f6;color:#2a1117}
    dialog::backdrop{background:#1a060cb0}dialog h2{margin:0 0 8px;font-size:22px}dialog p{margin:0 0 12px;line-height:1.7}dialog .small{font-size:14px;color:#75575f}
    dialog label{display:block;font-weight:600;margin:0 0 4px}dialog input:not([type=checkbox]),dialog select{width:100%;min-height:46px;font:inherit;font-size:16px;border:1px solid #dccdd0;border-radius:12px;padding:6px 12px;margin:0 0 12px;background:#fff;color:inherit}
    dialog .check{display:flex;gap:8px;align-items:center;font-weight:400;min-height:44px}dialog .check input{width:20px;height:20px}dialog div{display:flex;flex-wrap:wrap;gap:8px}dialog a{color:#5a1f30}
    #site-open{position:absolute;z-index:4;top:12px;left:12px;font-size:14px;box-shadow:0 3px 10px #0004}`;
  const opener = Object.assign(document.createElement('button'), { id: 'site-open', type: 'button' });
  const $ = i => box.querySelector('#' + i);
  const label = () => { opener.textContent = key ? 'المفتاح' : 'ضيف مفتاحك'; };
  const ask = () => { $('site-key').value = ''; $('site-key').placeholder = key ? 'محفوظ. اكتب واحد جديد لو هتغيره' : 'sk-ant-...'; $('site-model').value = model; $('site-keep').checked = !!read(localStorage, 'company-key'); if (!box.open) box.showModal(); };
  box.addEventListener('close', () => {
    if (box.returnValue === 'forget') { key = ''; write(localStorage, 'company-key', ''); write(sessionStorage, 'company-key', ''); }
    if (box.returnValue === 'ok') {
      key = $('site-key').value.trim() || key; model = $('site-model').value; write(localStorage, 'company-model', model);
      const keep = $('site-keep').checked; write(localStorage, 'company-key', keep ? key : ''); write(sessionStorage, 'company-key', key);
    }
    $('site-key').value = ''; box.returnValue = ''; label();
  });
  opener.onclick = ask;
  document.head.append(css); document.body.append(opener, box); label();

  // الصور بتتحفظ في المتصفح
  const urls = new Map();
  const idb = new Promise((ok, no) => { const q = indexedDB.open('company', 1); q.onupgradeneeded = () => q.result.createObjectStore('img'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
  const images = idb.then(db => new Promise(ok => { const c = db.transaction('img').objectStore('img').openCursor(); c.onsuccess = () => { const r = c.result; if (!r) return ok(); urls.set(r.key, URL.createObjectURL(r.value)); r.continue(); }; c.onerror = () => ok(); })).catch(() => {});
  window.companySite = { url: k => urls.get(k) || '' };
  const assets = { async upload(blob) {
    const id = 'img-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8), db = await idb;
    await new Promise((ok, no) => { const t = db.transaction('img', 'readwrite'); t.objectStore('img').put(blob, id); t.oncomplete = ok; t.onerror = () => no(t.error); });
    urls.set(id, URL.createObjectURL(blob)); return { id };
  } };
  const downloads = { async save({ filename, data }) { const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data])); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };

  const base64 = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.onerror = no; f.readAsDataURL(b); });
  const fail = (code, say, text) => ({ code, message: say, say, ...(text ? { text } : {}) });
  function httpError(status, type, msg, text) {
    if (status === 401 || status === 403) return fail('session_expired', 'المفتاح مش شغال. اضغط على "المفتاح" وراجعه.', text);
    if (/credit balance|billing|usage limit/i.test(msg) || status === 402) return fail('rate_limited', 'رصيدك في Claude API خلص، فالشغل وقف لوحده. اشحن وبعدها كمّل.', text);
    if (status === 429) return fail('rate_limited', 'وصلت لحد الاستخدام دلوقتي، فالشغل وقف. استنى شوية وكمّل.', text);
    if (status === 529 || type === 'overloaded_error') return fail('upstream_error', 'Claude عليه ضغط. جرب بعد دقيقة.', text);
    return fail('upstream_error', 'حصل خطأ من Claude. جرب تاني.', text);
  }
  async function sample(input, o = {}) {
    if (!key) { ask(); throw fail('not_granted', 'ضيف مفتاح Claude API الأول، وبعدها دوس كمّل.'); }
    const messages = (typeof input === 'string' ? [{ role: 'user', content: input }] : input).map(m => ({ role: m.role, content: [{ type: 'text', text: m.content }] }));
    if (o.images?.length) messages.at(-1).content.unshift(...await Promise.all(o.images.map(async b => ({ type: 'image', source: { type: 'base64', media_type: b.type || 'image/jpeg', data: await base64(b) } }))));
    let text = ''; const found = new Map(), cited = new Map(); let truncated = false;
    try {
      for (let turn = 0; turn < 3; turn++) {
        const body = { model, max_tokens: 8000, stream: true, messages };
        if (o.webSearch) body.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4 }];
        const res = await fetch(API, { method: 'POST', signal: o.signal, headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify(body) });
        if (!res.ok) { const e = (await res.json().catch(() => ({}))).error || {}; throw httpError(res.status, e.type, e.message || '', text); }
        const blocks = [], reader = res.body.pipeThrough(new TextDecoderStream()).getReader(); let buf = '', stop = '';
        for (;;) {
          const { value, done } = await reader.read(); if (done) break;
          buf += value; const lines = buf.split('\n'); buf = lines.pop();
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const e = JSON.parse(line.slice(5));
            if (e.type === 'error') throw httpError(0, e.error?.type, e.error?.message || '', text);
            if (e.type === 'content_block_start') { blocks[e.index] = structuredClone(e.content_block); if (Array.isArray(e.content_block.content)) e.content_block.content.forEach(x => x.url && found.set(x.url, x.title)); }
            if (e.type === 'content_block_delta') { const b = blocks[e.index], d = e.delta;
              if (d.type === 'text_delta') { b.text += d.text; text += d.text; o.onText?.({ text, delta: d.text }); }
              if (d.type === 'input_json_delta') b._json = (b._json || '') + d.partial_json;
              if (d.type === 'thinking_delta') b.thinking += d.thinking;
              if (d.type === 'signature_delta') b.signature = d.signature;
              if (d.type === 'citations_delta') { (b.citations ||= []).push(d.citation); if (d.citation.url) cited.set(d.citation.url, d.citation.title); } }
            if (e.type === 'content_block_stop') { const b = blocks[e.index]; if (b?._json) { b.input = JSON.parse(b._json); delete b._json; } }
            if (e.type === 'message_delta') stop = e.delta.stop_reason || stop;
          }
        }
        if (stop === 'refusal') throw { code: 'refused' };
        truncated = stop === 'max_tokens';
        if (stop !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: blocks.filter(Boolean) });
      }
    } catch (e) {
      if (e?.name === 'AbortError') throw { code: 'cancelled', ...(text ? { text } : {}) };
      if (e?.code && typeof e.code === 'string') throw e;
      throw fail('upstream_error', 'الاتصال اتقطع. راجع النت وكمّل.', text);
    }
    if (!text.trim()) throw fail('empty_completion', 'الرد جه فاضي. جرب تاني.');
    return { text, truncated, ...(o.webSearch ? { sources: [...(cited.size ? cited : found)].map(([url, title]) => ({ url, title })) } : {}) };
  }
  sample.limits = async () => ({ webSearch: { maxSearches: 4 }, images: { maxCount: 4 } });
  window.claude = { async use(name) { if (name === 'assets') { await images; return assets; } return { sample, downloads }[name] || null; } };
})();
