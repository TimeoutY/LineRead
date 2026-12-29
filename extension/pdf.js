import {getDocument, GlobalWorkerOptions, VerbosityLevel} from './pdfjs/pdf.min.mjs';

GlobalWorkerOptions.workerSrc = chrome.runtime.getURL('pdfjs/pdf.worker.min.mjs');
const $ = id => document.getElementById(id);
const number = $('number'), paper = $('paper'), text = $('text');
const original = $('original'), translation = $('translation');
const prefs = await chrome.storage.local.get(defaults);
let pdf, page = 0, generation = 0, pair, task;
const cache = new Map();

function status(message) {
  $('status').textContent = message;
}

function append(content, kind = '') {
  const node = document.createElement(kind === 'heading' ? 'h2' : 'p');
  node.className = kind;
  node.textContent = content;
  text.append(node);
}

// Reassemble PDF runs on the same baseline, including superscripts and subscripts.
function paragraphs(items, height, width) {
  const lines = [];
  for (const item of items) {
    if (!item.str?.trim()) continue;
    const [, , , , x, y] = item.transform;
    const last = lines.at(-1);
    const size = item.height;
    const value = item.str.trim();
    if (last && Math.abs(y - last.y) < Math.max(last.size, size) * .45 &&
        x >= last.x - 1 && x - last.end < size * 4) {
      const gap = x - last.end;
      const cite = size < last.size * .78 && /^\d{2,}$/.test(value) && y > last.y;
      last.value += cite ? '[' + value + ']' : (gap > size * .15 ? ' ' : '') + value;
      last.end = x + item.width;
      last.size = Math.max(last.size, size);
    } else {
      lines.push({x, y, size, end:x + item.width, font:item.fontName, value});
    }
  }
  const bodySize = lines.map(l => l.size).sort((a,b) => a-b)[Math.floor(lines.length / 2)];
  const out = [], footer = [];
  let prev;
  for (const [i, line] of lines.entries()) {
    const {x, y, size, end, value} = line;
    const next = lines[i+1];
    const short = end - x < width * .6;
    const section = size > bodySize * 1.18 || (short && size >= bodySize * .85 &&
      next && next.font !== line.font && (!prev || prev.font !== line.font) &&
      !/[.?!。](?:\[\d+\])?$/.test(value) && !/^[•\d]/.test(value));
    let kind = '';
    if (y < height * .065 || y > height * .935) kind = 'meta';
    else if (size < bodySize * .82) kind = 'note';
    else if (section) kind = 'heading';
    const gap = prev && prev.y - y;
    const separate = !prev || kind !== prev.kind || kind === 'meta' || kind === 'heading' ||
      gap < 0 || gap > size * 1.55 || Math.abs(x - prev.x) > size * 2 ||
      /^[•●▪]/.test(value) || (/^[0-9]+\s/.test(value) && kind === 'note') ||
      (prev.end - prev.x < width * .56 && /[.?!。]$/.test(prev.value));
    if (kind === 'meta' && y < height / 2) {
      footer.push({value,kind});
      prev = null;
      continue;
    }
    if (separate) out.push({value,kind});
    else out.at(-1).value += (prev.value.endsWith('-') ? '' : ' ') + value;
    prev = {...line,kind};
  }
  return out.concat(footer);
}

// Protect case-sensitive units, chemical notation and links from normalization by the model.
const literal = /https?:\/\/\S+|\b(?:[A-Z][a-z]?[-/])+(?:[A-Z][a-z]?\d*)+[+−-]?|\b\d[\d,.]*\s*(?:[munµkMGT]?Wh?|[munµkMGT]?Ah?|[munµkMGT]?V|[munµk]?M|Hz|kHz|GHz|°C)\b/g;
function protect(value) {
  const saved = [];
  const masked = value.replace(literal, match => 'ZXQ' + (saved.push(match) - 1) + 'XZ');
  return {masked, restore(translated) {
    const seen = new Set();
    const output = translated.replace(/ZXQ\s*(\d+)\s*XZ/gi, (match, index) => {
      seen.add(Number(index));
      return saved[index] ?? match;
    });
    return seen.size === saved.length && !/ZXQ\d/i.test(output) ? output : null;
  }};
}

async function translate(blocks, id) {
  if (!blocks.length) {
    status('无文字层');
    append('这一页没有可提取的文字。图片和扫描件需要先做文字识别。');
    return;
  }
  const sample = blocks.map(b => b.value).join(' ').slice(0,4000);
  const detected = await chrome.i18n.detectLanguage(sample);
  if (id !== generation) return;
  const source = prefs.source === 'auto' ? normalize(detected.languages[0]?.language) || 'en' : prefs.source;
  pair = {sourceLanguage:source, targetLanguage:prefs.target};
  $('target').textContent = languages[source] + ' → ' + languages[prefs.target];
  text.lang = prefs.target;
  if (source === prefs.target) status('原文与目标语言相同');
  for (const [i, {value, kind}] of blocks.entries()) {
    let result = cache.get(source + ':' + value);
    if (source === prefs.target || !/\p{L}/u.test(value) || /^https?:\/\//.test(value)) result = value;
    if (!result) {
      status('本机翻译中 · ' + (i+1) + ' / ' + blocks.length);
      const {masked,restore} = protect(value);
      const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
      let response = await chrome.runtime.sendMessage({type:'translate',pair,xml:escape(masked)});
      if (id !== generation) return;
      if (response.parts) {
        result = restore(response.parts.map(p => p.text).join(' '));
        if (!result) {
          // Translate around protected spans when the model drops a placeholder.
          const xml = escape(value).replace(literal, token => '<code>' + token + '</code>');
          response = await chrome.runtime.sendMessage({type:'translate',pair,xml});
          result = response.parts?.map(p => p.text ?? p.code).join(' ');
        }
      }
      if (id !== generation) return;
      if (response.prepare) {
        status('需要语言包');
        $('prepare').hidden = false;
        return;
      }
      if (response.error) {
        status('翻译暂停');
        append(response.error,'error');
        return;
      }
      if (cache.size >= 500) cache.delete(cache.keys().next().value);
      cache.set(source + ':' + value, result);
    }
    if (source === 'en' && prefs.target === 'zh' && /flow batter/i.test(sample)) {
      if (/flow batter/i.test(value)) result = result.replace(/(?:液压|流体|流量|流动|流)电池/g, (m, pos, str) =>
        str[pos - 1] === '液' ? m : '液流电池');
      if (kind === 'heading' && /architecture/i.test(value)) result = result.replace('建筑', '架构');
    }
    append(result, kind);
  }
  if (source !== prefs.target) status('已在本机翻译 · ' + blocks.length + ' 段');
}

async function show(n) {
  if (!pdf) return;
  const id = ++generation;
  page = Math.max(1, Math.min(pdf.numPages, Math.trunc(n) || 1));
  number.value = page;
  number.disabled = false;
  $('total').textContent = '/ ' + pdf.numPages;
  $('prev').disabled = page === 1;
  $('next').disabled = page === pdf.numPages;
  $('prepare').hidden = true;
  history.replaceState(null, '', '#page=' + page);
  paper.replaceChildren();
  text.replaceChildren();
  original.scrollTop = translation.scrollTop = 0;
  status('正在读取第 ' + page + ' 页…');
  try {
    const sheet = await pdf.getPage(page);
    if (id !== generation) return;
    const {height, width} = sheet.getViewport({scale:1});
    const canvas = document.createElement('canvas');
    const viewport = sheet.getViewport({scale:Math.min(2400/width, 3200/height)});
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    paper.append(canvas);
    const render = sheet.render({canvas,viewport,isEditing:false}).promise;
    const [content] = await Promise.all([sheet.getTextContent(),render]);
    sheet.cleanup();
    if (id !== generation) return;
    await translate(paragraphs(content.items, height, width), id);
  } catch (e) {
    if (id !== generation) return;
    status('本页处理失败');
    append('请重新跳转到本页，或选择本地 PDF 文件重试。','error');
    console.warn(e.name, e.message);
  }
}

async function download(url, id) {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (id !== generation) return;
    try {
      const response = await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
      if (response.ok) return await response.arrayBuffer();
      if (attempt || ![408, 500, 502, 503, 504].includes(response.status)) {
        throw Error('网站返回 HTTP ' + response.status);
      }
    } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      if (attempt) throw Error('网络连接失败或网站限制了文件访问');
    }
    if (id !== generation) return;
    status('下载中断，正在重试…');
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}

async function load(file) {
  const id = ++generation;
  task?.destroy();
  $('retry').hidden = true;
  cache.clear();
  pdf = null;
  number.disabled = $('prev').disabled = $('next').disabled = true;
  $('prepare').hidden = true;
  paper.replaceChildren();
  text.replaceChildren();
  status('正在读取 PDF…');
  try {
    let data, name, n = 1;
    if (file) {
      data = await file.arrayBuffer();
      name = file.name;
    } else {
      const tab = await chrome.tabs.get(Number(new URLSearchParams(location.search).get('tab')));
      if (!/^https?:/.test(tab.url) || !await isPDF(tab)) throw Error('原始 PDF 标签页已关闭或已跳转。');
      n = Number(new URLSearchParams(location.hash.slice(1)).get('page'));
      const url = new URL(tab.url);
      url.hash = '';
      name = url.hostname + ' / ' + decodeURIComponent(url.pathname.split('/').pop());
      try {
        data = await download(url, id);
      } catch (error) {
        if (id !== generation) return;
        status('下载失败');
        append(error.message + '。请重试，或保存 PDF 后点击右上角的「打开文件」。', 'error');
        $('retry').hidden = false;
        return;
      }
    }
    if (id !== generation) return;
    $('name').textContent = $('name').title = name;
    document.title = '行间译 · ' + name;
    task = getDocument({data, isEvalSupported:false, useWasm:false, verbosity:VerbosityLevel.ERRORS,
      standardFontDataUrl:chrome.runtime.getURL('pdfjs/standard_fonts/')});
    const doc = await task.promise;
    if (id !== generation) return;
    pdf = doc;
    await show(n);
  } catch (error) {
    if (id !== generation) return;
    status('无法读取 PDF');
    append(error.name === 'PasswordException' ? '此文件已加密，请选择已解锁的 PDF。' :
      '无法直接读取这份文件。请先将 PDF 保存到电脑，再点击右上角的「打开文件」。', 'error');
    console.warn(error.name, error.message);
  }
}

$('retry').onclick = () => load();
$('open').onclick = () => $('file').click();
$('file').onchange = e => {
  if (e.target.files.length) load(e.target.files[0]);
  e.target.value = '';
};
$('prev').onclick = () => show(page - 1);
$('next').onclick = () => show(page + 1);
number.onfocus = () => number.select();
number.onchange = () => show(Number(number.value) || page);
number.onkeydown = e => { if (e.key === 'Enter') number.blur(); };
document.addEventListener('keydown', e => {
  if (e.target === number || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'ArrowLeft' && page > 1) show(page - 1);
  if (e.key === 'ArrowRight' && page < pdf?.numPages) show(page + 1);
});
$('prepare').onclick = async () => {
  const id = generation;
  $('prepare').disabled = true;
  try {
    const requested = pair;
    const session = await Translator.create({...requested, monitor:m => {
      m.addEventListener('downloadprogress', e => {
        if (id === generation) status('下载语言包 ' + Math.floor(e.loaded * 100) + '%');
      });
    }}).catch(async error => {
      if (error.name === 'NotSupportedError' && await Translator.availability(requested) === 'available')
        return Translator.create(requested);
      throw error;
    });
    session.destroy();
    if (id === generation) show(page);
  } catch {
    if (id === generation) status('请联网重试');
  } finally { $('prepare').disabled = false; }
};

const sync = $('sync');
sync.onclick = () => sync.setAttribute('aria-pressed', sync.getAttribute('aria-pressed') !== 'true');
let moving;
for (const [from,to] of [[original,translation],[translation,original]]) {
  from.onscroll = () => {
    if (from === moving || sync.getAttribute('aria-pressed') !== 'true') return;
    const ratio = from.scrollTop / Math.max(1, from.scrollHeight - from.clientHeight);
    moving = to;
    to.scrollTop = ratio * (to.scrollHeight - to.clientHeight);
    requestAnimationFrame(() => { moving = null; });
  };
}
load();
