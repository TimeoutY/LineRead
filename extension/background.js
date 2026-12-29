importScripts('common.js');

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => chrome.contextMenus.create({
    id:'selection', title:'用行间译翻译选中文字', contexts:['selection'],
    documentUrlPatterns:['https://*/*','http://*/*']
  }));
});

let creating;
async function translate(message) {
  const contexts = await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']});
  if (!contexts.length) {
    creating ??= chrome.offscreen.createDocument({
      url:'engine.html', reasons:['DOM_PARSER'],
      justification:'解析段落中的行内代码标记，在扩展文档中使用 Chrome 本地翻译模型。'
    }).finally(() => { creating = null; });
    await creating;
  }
  return chrome.runtime.sendMessage({...message, type:'engine'});
}

async function run(tabId, action, text) {
  if (action === 'auto' && await isPDF(await chrome.tabs.get(tabId))) return;
  const prefs = await chrome.storage.local.get(defaults);
  const sourceLanguage = prefs.source === 'auto' ? await detect(tabId, text, prefs.target) : prefs.source;
  const pair = {sourceLanguage, targetLanguage:prefs.target};
  return sendToPage(tabId, {action, pair, style:prefs.style, text, autoSource:prefs.source === 'auto'});
}

chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== 'toggle' || !tab) return;
  if (await isPDF(tab)) return readPDF(tab);
  try { await run(tab.id, 'toggle'); }
  catch { await chrome.action.openPopup().catch(() => {}); }
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'selection') run(tab.id, 'selection', info.selectionText).catch(console.warn);
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!sender.tab || sender.frameId !== 0) return;
  let job;
  if (message.type === 'translate') job = translate(message);
  else if (message.type === 'auto') job = run(sender.tab.id, 'auto');
  else if (message.type === 'prepare') {
    const params = new URLSearchParams(message.pair);
    job = chrome.tabs.create({url:'popup.html?' + params}).then(() => true);
  } else return;
  job.then(respond, () => respond({error:'翻译组件启动失败，请刷新网页后重试。'}));
  return true;
});
