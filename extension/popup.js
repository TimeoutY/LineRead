const $ = selector => document.querySelector(selector);
const source = $('#source'), target = $('#target'), auto = $('#auto'), go = $('#go');
const full = $('#full');
const statusLine = $('#status'), progress = $('progress');
const params = new URLSearchParams(location.search);
const setup = params.has('sourceLanguage');
let tab, pattern, siteId, detected, prefs, state, needsPack, checking = 0;
const pair = () => ({sourceLanguage:source.value === 'auto' ? detected : source.value, targetLanguage:target.value});

function status(text, error = false) {
  statusLine.textContent = text;
  statusLine.className = error ? 'error' : '';
}

function button(text, disabled = false) {
  $('#go span').textContent = text;
  go.disabled = disabled;
  full.hidden = setup || !pattern || disabled;
  $('#full span').textContent = state?.full ? '切换为双语阅读' : '整页翻译 · 仅看译文';
  $('kbd').hidden = disabled || !$('kbd').textContent;
}

function style(mode) {
  $('#preview').dataset.mode = mode;
  for (const b of document.querySelectorAll('[data-style]')) b.setAttribute('aria-pressed', b.dataset.style === mode);
}

async function refresh() {
  const version = ++checking;
  $('#from').textContent = source.value === 'auto' ? '原文 · ' + languages[detected] : '原文';
  status('');
  if (state?.active) {
    button('恢复原文');
    status((state.full ? '整页翻译 · ' : '双语阅读 · ') + '已翻译 ' + state.count + ' 处');
    return;
  }
  const options = pair();
  if (options.sourceLanguage === options.targetLanguage) {
    button('原文与译文语言相同', true);
    return;
  }
  button('正在检查…', true);
  let availability;
  try { availability = await self.Translator?.availability(options); } catch {}
  if (version !== checking) return;
  needsPack = availability !== 'available';
  if (!availability || availability === 'unavailable') {
    button('本地翻译不可用', true);
    status('请检查 Chrome 版本、语言组合和浏览器策略。', true);
  } else if (availability !== 'available') {
    button(setup ? '开始准备' : '准备语言包');
    status(setup ? 'Chrome 会按需联网下载语言包。请保持本标签页打开，可以切换到其他网页。' :
      '首次使用需在新标签页准备语言包，之后可离线翻译。');
  } else if (setup) {
    button('语言包已就绪', true);
    status('请返回原网页，重新执行翻译。');
  } else button('双语阅读');
}

function lock(busy) {
  full.disabled = busy;
  source.disabled = target.disabled = $('#swap').disabled = busy || setup;
  auto.disabled = busy || setup || !pattern;
}

async function init() {
  prefs = await chrome.storage.local.get(defaults);
  style(prefs.style);
  source.add(new Option('自动检测','auto'));
  for (const [code, name] of Object.entries(languages)) {
    source.add(new Option(name, code));
    target.add(new Option(name, code));
  }
  source.value = prefs.source;
  target.value = prefs.target;
  if (setup) {
    document.body.className = 'setup';
    source.value = params.get('sourceLanguage');
    target.value = params.get('targetLanguage');
    lock(false);
    await refresh();
    return;
  }
  [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  try {
    const url = new URL(tab.url);
    if (!['http:','https:'].includes(url.protocol)) throw Error();
    if (await isPDF(tab)) {
      $('section').hidden = true;
      $('.languages').style.display = 'none';
      $('kbd').textContent = (await chrome.commands.getAll()).find(c => c.name === 'toggle')?.shortcut || '';
      button('双语阅读 PDF');
      status('从原网站读取 PDF，在本机逐页翻译。');
      go.onclick = async () => { await readPDF(tab); window.close(); };
      return;
    }
    detected = await detect(tab.id, null, prefs.target);
    state = await sendToPage(tab.id, {action:'state'});
    pattern = url.protocol + '//' + url.hostname + '/*';
    siteId = 'site-' + encodeURIComponent(pattern);
    $('#domain').textContent = url.hostname;
  } catch {
    lock(true);
    $('#domain').textContent = '此页无法使用扩展';
    button('请打开普通网页', true);
    status('请在普通网页或在线 PDF 上使用。');
    return;
  }
  const registered = await chrome.scripting.getRegisteredContentScripts({ids:[siteId]});
  auto.checked = !!registered.length && await chrome.permissions.contains({origins:[pattern]});
  const command = (await chrome.commands.getAll()).find(c => c.name === 'toggle');
  $('kbd').textContent = command?.shortcut || '';
  lock(false);
  await refresh();
}

async function change() {
  await chrome.storage.local.set({source:source.value, target:target.value});
  if (state?.active) state = await sendToPage(tab.id, {action:'stop'});
  if (source.value === 'auto') detected = await detect(tab.id, null, target.value);
  await refresh();
}

source.onchange = target.onchange = change;
$('#swap').onclick = () => {
  const {sourceLanguage, targetLanguage} = pair();
  source.value = targetLanguage;
  target.value = sourceLanguage;
  change();
};

for (const b of document.querySelectorAll('[data-style]')) b.onclick = async () => {
  prefs.style = b.dataset.style;
  style(prefs.style);
  await chrome.storage.local.set({style:prefs.style});
  if (state?.active) await sendToPage(tab.id, {action:'style',style:prefs.style});
};

auto.onchange = async () => {
  auto.disabled = true;
  try {
    if (auto.checked) {
      if (!await chrome.permissions.request({origins:[pattern]})) {
        auto.checked = false;
        return;
      }
      if (!(await chrome.scripting.getRegisteredContentScripts({ids:[siteId]})).length)
        await chrome.scripting.registerContentScripts([{id:siteId, matches:[pattern], js:['auto.js'], runAt:'document_idle'}]);
      status('下次打开此网站时自动翻译。');
    } else {
      await chrome.scripting.unregisterContentScripts({ids:[siteId]});
      await chrome.permissions.remove({origins:[pattern]});
      await refresh();
    }
  } catch {
    auto.checked = !!(await chrome.scripting.getRegisteredContentScripts({ids:[siteId]})).length;
    if (!auto.checked) await chrome.permissions.remove({origins:[pattern]}).catch(() => {});
    status('未能更改本站权限，请检查扩展设置。', true);
  } finally { auto.disabled = false; }
};

full.onclick = () => runTranslation(!state?.full);
go.onclick = () => runTranslation(setup && params.get('full') === 'true', true);

async function runTranslation(only, primary = false) {
  lock(true);
  try {
    if (primary && state?.active) {
      state = await sendToPage(tab.id, {action:'stop'});
      await refresh();
      return;
    }
    const options = pair();
    const start = {action:'start', pair:options, style:prefs.style, full:only,
      autoSource:setup ? params.get('autoSource') === 'true' : source.value === 'auto'};
    if (!setup && needsPack) {
      const [{documentId}] = await chrome.scripting.executeScript({target:{tabId:tab.id}, func:() => true});
      const query = new URLSearchParams({...options, tabId:tab.id, documentId, full:only, autoSource:start.autoSource});
      await chrome.tabs.create({url:'popup.html?' + query});
      window.close();
      return;
    }
    button('正在准备…', true);
    status('正在启动 Chrome 本地翻译模型…');
    const session = await Translator.create({...options, monitor(m) {
      m.addEventListener('downloadprogress', e => {
        progress.hidden = false;
        progress.value = e.loaded;
        status('正在准备语言包 ' + Math.floor(e.loaded * 100) + '%，请保持本标签页打开。');
      });
    }}).catch(async error => {
      // Chrome can finish registering an installed pack during the first create().
      if (error.name === 'NotSupportedError' && await Translator.availability(options) === 'available')
        return Translator.create(options);
      throw error;
    });
    session.destroy();
    if (setup) {
      button('语言包已就绪', true);
      status('请返回原网页，重新执行翻译。');
      if (params.has('documentId')) {
        const sent = await chrome.tabs.sendMessage(Number(params.get('tabId')),
          start,
          {documentId:params.get('documentId')}).catch(() => null);
        if (sent?.active) status('原网页已开始翻译，可以关闭此标签页。');
      }
      return;
    }
    state = await sendToPage(tab.id, start);
    window.close();
  } catch (err) {
    button('重试');
    status(err.name === 'NotSupportedError' ? 'Chrome 暂时无法启动该语言组合，请稍后重试或更换语言。' :
      '启动失败，请检查网络能否下载 Chrome 语言包，再刷新网页重试。', true);
  } finally {
    progress.hidden = true;
    lock(false);
  }
}

init().catch(() => {
  button('暂时无法使用', true);
  status('请刷新网页后重新打开插件。', true);
});
