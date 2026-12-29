const languages = {
  en:'英语', zh:'简体中文', 'zh-Hant':'繁体中文', ja:'日语', ko:'韩语', fr:'法语',
  de:'德语', es:'西班牙语', ru:'俄语', it:'意大利语', pt:'葡萄牙语', ar:'阿拉伯语',
  vi:'越南语', th:'泰语', nl:'荷兰语', pl:'波兰语', tr:'土耳其语', id:'印尼语',
  hi:'印地语', uk:'乌克兰语', sv:'瑞典语', da:'丹麦语', cs:'捷克语', el:'希腊语',
  fi:'芬兰语', he:'希伯来语', hu:'匈牙利语', no:'挪威语', ro:'罗马尼亚语',
  bg:'保加利亚语', bn:'孟加拉语', hr:'克罗地亚语', kn:'卡纳达语', lt:'立陶宛语',
  mr:'马拉地语', sk:'斯洛伐克语', sl:'斯洛文尼亚语', ta:'泰米尔语', te:'泰卢固语'
};
const defaults = {source:'auto', target:'zh', style:'line'};

function normalize(lang) {
  if (/^zh-(tw|hk|mo|hant)/i.test(lang)) return 'zh-Hant';
  const code = lang?.toLowerCase().split('-')[0];
  return Object.hasOwn(languages, code) ? code : null;
}

async function detect(tabId, selection, target) {
  if (selection) {
    const result = await chrome.i18n.detectLanguage(selection);
    const lang = normalize(result.languages[0]?.language);
    if (lang && result.isReliable) return lang;
    if (/\p{Script=Hiragana}|\p{Script=Katakana}/u.test(selection)) return 'ja';
    if (/\p{Script=Hangul}/u.test(selection)) return 'ko';
    if (/\p{Script=Han}/u.test(selection)) return 'zh';
  }
  const [{result}] = await chrome.scripting.executeScript({
    target:{tabId}, func:() => {
      const page = document.documentElement.lang;
      if (!/(^|\.)(x|twitter)\.com$/i.test(location.hostname)) return {page};
      const posts = [...document.querySelectorAll('[data-testid="tweetText"],article div[dir="auto"][lang]')];
      return {page, languages:posts.map(el => el.lang)};
    }
  });
  const page = normalize(result.page) || normalize(await chrome.tabs.detectLanguage(tabId));
  if (result.languages && !selection) {
    const sources = result.languages.map(normalize).filter(lang => lang && lang !== target);
    return sources.find(lang => lang === 'en') || sources[0] ||
      (page && page !== target ? page : target === 'en' ? 'zh' : 'en');
  }
  if (selection && /^\p{ASCII}+$/u.test(selection) && ['zh','zh-Hant','ko','ja'].includes(page)) return 'en';
  return page || 'en';
}

async function sendToPage(tabId, message) {
  await chrome.scripting.executeScript({target:{tabId}, files:['reader.js']});
  return chrome.tabs.sendMessage(tabId, message, {frameId:0});
}

async function isPDF(tab) {
  if (!/^https?:/.test(tab.url)) return false;
  try {
    const [{result}] = await chrome.scripting.executeScript({
      target:{tabId:tab.id}, func:() => document.contentType === 'application/pdf'
    });
    return result;
  } catch {
    return /\.pdf($|[?#])|#page=\d+/i.test(tab.url);
  }
}

function readPDF(tab) {
  const hash = new URLSearchParams(new URL(tab.url).hash.slice(1));
  const page = parseInt(hash.get('page'), 10) || 1;
  return chrome.tabs.create({url:'pdf.html?tab=' + tab.id + '#page=' + page, openerTabId:tab.id});
}
