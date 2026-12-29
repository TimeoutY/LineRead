(() => {
  if (globalThis.lineReadActive) return;
  globalThis.lineReadActive = true;

  const block = 'h1,h2,h3,h4,h5,h6,p,li,dt,dd,blockquote,figcaption,td,th,summary,div,article,section,main,[role="heading"],span[lang][dir]:not([data-lineread])';
  const skip = 'pre,code,kbd,samp,textarea,input,select,button,script,style,svg,math,canvas,noscript,template,nav,[role="navigation"],[role="button"],[role="textbox"],[contenteditable]:not([contenteditable="false"]),[hidden],[aria-hidden="true"],[translate="no"],.notranslate,[data-lineread]';
  const own = new WeakSet();
  let current, notice, card;
  const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');

  function paragraph(el) {
    if (!el.isConnected || el.closest(skip) || el.querySelector(block + ',pre,ul,ol,table,form')) return '';
    if (!el.checkVisibility({visibilityProperty:true})) return '';
    let xml = '', prose = '';
    function visit(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        prose += node.data;
        xml += escape(node.data);
      } else if (node.nodeType === Node.ELEMENT_NODE && !own.has(node)) {
        if (node.matches('code,kbd,samp')) xml += '<code>' + escape(node.textContent) + '</code>';
        else if (node.matches('br')) xml += ' ';
        else if (!node.matches(skip)) node.childNodes.forEach(visit);
      }
    }
    el.childNodes.forEach(visit);
    if (!/\p{L}/u.test(prose) || /^(https?:\/\/|www\.)\S+$/.test(prose.trim())) return '';
    if (current.pair.targetLanguage === 'zh' && current.pair.sourceLanguage === 'en' &&
        !/[a-z]{2}/i.test(prose)) return '';
    return xml.replace(/\s+/g,' ').trim();
  }

  function paint(host, style) {
    const color = 'color-mix(in srgb,currentColor 12%,transparent)';
    host.style.cssText = 'all:initial!important;display:block!important;font:inherit!important;color:inherit!important;' +
      'text-align:inherit!important;overflow-wrap:anywhere!important;letter-spacing:normal!important;' +
      'line-height:1.65!important;font-size:.95em!important;margin:.38em 0 .12em!important;';
    if (style === 'line') {
      host.style.setProperty('border-inline-start','3px solid #8589f7','important');
      host.style.setProperty('padding-inline-start','.72em','important');
    } else if (style === 'tint') {
      host.style.setProperty('background', color,'important');
      host.style.setProperty('border-radius','6px','important');
      host.style.setProperty('padding','.32em .65em','important');
    }
  }

  function output(el, parts, state) {
    const host = document.createElement('span');
    host.dataset.lineread = 'translation';
    host.lang = state.pair.targetLanguage;
    host.dir = 'auto';
    host.translate = false;
    own.add(host);
    paint(host, state.style);
    const root = host.attachShadow({mode:'closed'});
    parts.forEach((part, i) => {
      if (i) root.append(' ');
      if (part.code) {
        const code = document.createElement('code');
        code.style.cssText = 'font: .92em ui-monospace,monospace;white-space:pre-wrap';
        code.textContent = part.code;
        root.append(code);
      } else root.append(part.text);
    });
    el.append(host);
    return host;
  }

  function panel(kind) {
    const host = document.createElement('div');
    host.dataset.lineread = kind;
    own.add(host);
    const root = host.attachShadow({mode:'closed'});
    const css = document.createElement('style');
    css.textContent = `
      :host { all:initial!important; position:fixed!important; z-index:2147483647!important;
        display:block!important; bottom:24px!important; right:20px!important;
        font:14px/1.65 system-ui,sans-serif!important; color:#1b2544!important; }
      section { background:white; border:1px solid #dfe1f1; border-radius:16px;
        box-shadow:0 8px 36px #14215124; padding:12px 16px; max-width:min(390px,80vw); }
      header {display:flex;align-items:center;gap:10px}
      strong {color:#504be4;white-space:nowrap;font-size:14px}
      p {margin:9px 0 3px;font-size:16px;line-height:1.65;overflow-wrap:anywhere;
         white-space:pre-wrap;max-height:48vh;overflow:auto}
      button {border:0;background:#eff0ff;color:#4742c6;padding:6px 10px;cursor:pointer;
         font:inherit;line-height:1.4;border-radius:8px;white-space:nowrap}
      button:hover {background:#dcdeff}
      button:last-child {margin-left:auto;font-size:18px;padding:3px 7px;background:transparent;color:#68728b}
      button:last-child:hover {background:#f1f3fa}
      @media(prefers-color-scheme:dark){
        section{background:#22253a;color:#f2f4ff;border-color:#383f58}
        strong{color:#b3b5ff}
      }`;
    const box = document.createElement('section');
    const row = document.createElement('header');
    const title = document.createElement('strong');
    title.textContent = '行间译';
    row.append(title);
    box.append(row);
    root.append(css, box);
    const button = (label, action) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = action;
      row.append(b);
      return b;
    };
    document.documentElement.append(host);
    return {host, row, box, button};
  }

  function inform(text, state, prepare) {
    notice?.remove();
    const {host, row, button} = panel('notice');
    notice = host;
    row.append(text);
    if (prepare) button('准备语言包', () => chrome.runtime.sendMessage({type:'prepare',pair:prepare}));
    if (state) button('恢复原文', stop);
    button('×', () => host.remove()).ariaLabel = '关闭';
    if (!prepare) setTimeout(() => host.remove(), 4500);
  }

  async function selected({pair, text}) {
    card?.remove();
    notice?.remove();
    const {host, box, button} = panel('selection');
    card = host;
    const body = document.createElement('p');
    body.dir = 'auto';
    body.textContent = '正在本机翻译…';
    box.append(body);
    button('×', () => host.remove()).ariaLabel = '关闭';
    if (pair.sourceLanguage === pair.targetLanguage) {
      body.textContent = '原文与译文语言相同，请在插件中切换目标语言。';
      return;
    }
    const result = await request(pair, escape(text));
    if (!host.isConnected) return;
    if (result.prepare) {
      host.remove();
      inform('首次使用此语言', null, pair);
    } else body.textContent = result.error || result.parts.map(p => p.text).join(' ');
  }

  async function request(pair, xml) {
    try {
      const result = await chrome.runtime.sendMessage({type:'translate', pair, xml});
      if (result) return result;
    } catch {}
    return {error:'插件连接中断，请刷新页面后重试。'};
  }

  function stop() {
    notice?.remove();
    if (!current) return;
    current.changes.disconnect();
    current.visible.disconnect();
    for (const {host} of current.done.values()) host.remove();
    current = null;
  }

  async function drain(state) {
    if (state.busy || state !== current) return;
    state.busy = true;
    while (state.queue.size && state === current) {
      const el = state.queue.values().next().value;
      state.queue.delete(el);
      const xml = paragraph(el);
      const prev = state.done.get(el);
      if (prev && prev.xml === xml && prev.host.parentElement === el) continue;
      prev?.host.remove();
      state.done.delete(el);
      if (!xml) continue;
      let parts = state.cache.get(xml);
      if (!parts) {
        const result = await request(state.pair, xml);
        if (state !== current) return;
        if (result.prepare || result.error) {
          const keep = state.done.size > 0;
          if (!keep) stop();
          inform(result.error || '需要本地语言包', keep && state, result.prepare && state.pair);
          state.busy = false;
          state.queue.clear();
          return;
        }
        parts = result.parts;
        if (state.cache.size >= 400) state.cache.delete(state.cache.keys().next().value);
        state.cache.set(xml, parts);
      }
      if (paragraph(el) !== xml) continue;
      if (parts.length) state.done.set(el, {xml, host:output(el, parts, state)});
    }
    state.busy = false;
    if (!state.started && state.done.size) {
      state.started = true;
      inform('已开启双语阅读', state);
    }
  }

  function start({pair, style, action}) {
    stop();
    if (pair.sourceLanguage === pair.targetLanguage) {
      if (action !== 'auto') inform('语言相同，请切换目标语言');
      return;
    }
    const state = current = {pair, style, done:new Map(), cache:new Map(), queue:new Set()};
    state.visible = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) state.queue.add(entry.target);
        else state.queue.delete(entry.target);
      }
      drain(state);
    }, {rootMargin:'650px 0px'});
    function watch(el) {
      if (el.matches(block) && !el.closest(skip) && !el.querySelector(block)) state.visible.observe(el);
    }
    function scan(root) {
      watch(root);
      root.querySelectorAll(block).forEach(watch);
    }
    scan(document.body);
    state.changes = new MutationObserver(records => {
      for (const record of records) {
        const changed = [...record.addedNodes, ...record.removedNodes];
        if (changed.length && changed.every(node => own.has(node)) &&
            !changed.some(node => state.done.get(record.target)?.host === node && !node.isConnected)) continue;
        const parent = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        if (!parent || parent.closest(skip)) continue;
        const el = parent.closest(block);
        if (el) {
          if (state.done.has(el)) state.queue.add(el);
          else watch(el);
        }
        for (const node of record.addedNodes) if (node.nodeType === 1 && !own.has(node)) scan(node);
        for (const node of record.removedNodes) {
          if (node.nodeType !== 1 || node.isConnected || own.has(node)) continue;
          for (const item of [node, ...node.querySelectorAll(block)]) {
            state.visible.unobserve(item);
            state.queue.delete(item);
            state.done.get(item)?.host.remove();
            state.done.delete(item);
          }
        }
      }
      drain(state);
    });
    state.changes.observe(document.body, {subtree:true,childList:true,characterData:true});
    if (action !== 'auto') inform('正在翻译当前页面…', state);
    setTimeout(() => {
      if (current === state && !state.done.size && !state.busy && action !== 'auto')
        inform('暂未找到正文，滚动后会继续查找', state);
    }, 2200);
  }

  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!msg.action) return;
    if (msg.action === 'selection') selected(msg);
    if (msg.action === 'stop' || msg.action === 'start' || msg.action === 'toggle') card?.remove();
    if (msg.action === 'style' && current) {
      current.style = msg.style;
      for (const {host} of current.done.values()) paint(host, msg.style);
    }
    if (msg.action === 'toggle' && current) stop();
    else if (msg.action === 'toggle' || msg.action === 'start' || (msg.action === 'auto' && !current)) start(msg);
    else if (msg.action === 'stop') stop();
    reply({active:!!current, count:current?.done.size || 0, pair:current?.pair});
  });
})();
