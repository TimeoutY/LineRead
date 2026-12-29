// The only markup we accept is escaped text interspersed with <code> nodes.
const parser = new DOMParser();
const sessions = new Map();

async function open(pair) {
  if (!self.Translator) throw Error('当前 Chrome 不支持本地翻译。');
  const key = pair.sourceLanguage + '/' + pair.targetLanguage;
  if (!sessions.has(key)) {
    const state = await Translator.availability(pair);
    if (state === 'unavailable') throw Error('此语言组合不可用，请在插件中更换语言。');
    if (state !== 'available') return null;
    if (!sessions.has(key)) {
      sessions.set(key, Translator.create(pair).catch(e => { sessions.delete(key); throw e; }));
    }
  }
  const session = await sessions.get(key);
  clearTimeout(session.idle);
  session.idle = setTimeout(() => {
    session.destroy();
    sessions.delete(key);
  }, 300000);
  return session;
}

async function translateText(session, text) {
  if (text.length <= 1200) {
    try { return await session.translate(text); }
    catch (e) { if (e.name !== 'QuotaExceededError' || text.length < 20) throw e; }
  }
  const mid = Math.floor(text.length / 2);
  const boundary = text.slice(mid).search(/[\s。！？]/u);
  const split = boundary >= 0 && boundary < mid / 2 ? mid + boundary + 1 : mid;
  return (await translateText(session, text.slice(0, split))) + ' ' +
    (await translateText(session, text.slice(split)));
}

async function processParagraph({pair, xml}) {
  const session = await open(pair);
  if (!session) return {prepare:true};
  const doc = parser.parseFromString('<p>' + xml + '</p>', 'application/xml');
  if (doc.documentElement.localName !== 'p') throw Error('段落格式异常');
  const parts = [];
  for (const node of doc.documentElement.childNodes) {
    const text = node.textContent.trim();
    if (!text) continue;
    if (node.nodeName === 'code') parts.push({code:text});
    else parts.push({text:/\p{L}/u.test(text) ? await translateText(session, text) : text});
  }
  return {parts};
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type !== 'engine' || sender.tab) return;
  processParagraph(message).then(respond, e => {
    respond({error:e.name === 'Error' ? e.message : '本地翻译失败，请检查语言包后重试。'});
  });
  return true;
});
