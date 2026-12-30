export const isAndroid = () => typeof window.FolioNative?.requestFeed === 'function';
const waiting = new Map();
document.addEventListener('folio-native', event => {
  const message = event.detail;
  const task = waiting.get(message?.requestId);
  if (!task) return;
  waiting.delete(message.requestId);
  clearTimeout(task.timer);
  message.error ? task.reject(new Error(message.error)) : task.resolve(message.result);
});
export function nativeCall(method, args = [], timeout = 180000) {
  return new Promise((resolve, reject) => {
    const requestId = 'folio-' + Date.now() + '-' + Math.random().toString(36).slice(2);
    const timer = setTimeout(() => { waiting.delete(requestId); reject(new Error('A operação demorou mais que o esperado. Tente novamente.')); }, timeout);
    waiting.set(requestId, { resolve, reject, timer });
    try { window.FolioNative[method](requestId, ...args); }
    catch (error) { waiting.delete(requestId); clearTimeout(timer); reject(error); }
  });
}
// Only the bundled edition can register original Fólio notes. RSS data never grants rights.
const notes=new WeakSet()
export function registerCatalog(items){
 for(const a of items)if(a.editorial===true&&a.author==='Fólio'&&a.category==='mechanical'&&/^folio-mec-[0-9a-f]{20}$/.test(a.id))notes.add(a)
}
export function hasOpenRights(article) {
  if(notes.has(article))return article.allowExport===true;
  return article?.rightsVerified === true && article.allowExport === true && /^CC BY(?:-SA)? (?:2\.0|2\.5|3\.0|4\.0)$/.test(article.license || '');
}
export const canTranslate = article => hasOpenRights(article) && article.allowTranslation === true;
export function attribution(article, translated = false) {
  if(notes.has(article))return 'Fólio • '+article.title+'. Referência: '+(article.reference||article.source)+', '+article.url+'. '+article.changesNotice
  return `“${article.title}”, ${article.author || article.source}. Original: ${article.url}. Licença: ${article.license || 'Direitos não verificados'}${article.licenseUrl ? ' — ' + article.licenseUrl : ''}. ${article.changesNotice || ''}${translated ? ' Tradução para português; consulte o original para conferir termos técnicos.' : ''} Sem afiliação ou endosso da fonte.`;
}
export function translationInput(article) {
  const blocks = article.blocks || article.content.split(/\n\s*\n/).map(text => ({ type:'paragraph', text }));
  return article.title + '\n\n' + blocks.map((block, index) => block.type === 'code' ? `// FOLIO_CODE_${index}` : block.text).join('\n\n');
}
export function restoreTranslation(raw, article) {
  const parts = raw.split(/\n\s*\n/);
  const title = parts.shift() || article.title;
  const blocks = parts.map(text => {
    const marker = text.trim().match(/^\/\/ FOLIO_CODE_(\d+)$/);
    const original = marker && article.blocks?.[Number(marker[1])];
    return original?.type === 'code' ? { ...original } : { type:'paragraph', text };
  });
  return { title, blocks, content: blocks.map(b => b.text).join('\n\n') };
}
export function enforcePolicy(article) {
  if (hasOpenRights(article)) return article;
  const content = (article.content || article.summary || '').slice(0,400);
  return { ...article, content, summary: (article.summary || content).slice(0,310), blocks: undefined, localized: undefined, fullContent: false, allowExport: false, allowTranslation: false, rightsVerified: false, contentNotice: 'Prévia da fonte. Reprodução integral, tradução e exportação não foram habilitadas sem licença verificada.' };
}
let browserTranslator;
export async function translateText(text, source = 'en', target = 'pt') {
  if (!text?.trim()) return text || '';
  if (isAndroid()) return nativeCall('translate', [text, source, target], 300000);
  if (!('Translator' in window)) throw new Error('Tradução local não está disponível neste navegador. No APK, ela usa o modelo instalado no aparelho.');
  if (!browserTranslator) {
    const available = await window.Translator.availability({ sourceLanguage: source, targetLanguage: target });
    if (available === 'unavailable') throw new Error('Este navegador não oferece o modelo inglês–português. Use o APK Android.');
    browserTranslator = await window.Translator.create({ sourceLanguage: source, targetLanguage: target });
  }
  const paragraphs = text.split(/\n\s*\n/);
  const result = [];
  for (const paragraph of paragraphs) {
    // Code is preserved verbatim to avoid changing syntax and identifiers.
    if (/^(?:const |let |function |class |import |<\w|self\.|navigator\.|\/\/|\{)/.test(paragraph.trim())) result.push(paragraph);
    else result.push(await browserTranslator.translate(paragraph));
  }
  return result.join('\n\n');
}
export function downloadText(filename, content, type = 'text/plain;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
export function paginateBlocks(blocks, size = 21, mobile = false, immersive = false) {
  // Deterministic chunks with natural breaks. Sheets may scroll for long code blocks.
  const width = typeof innerWidth === 'number' ? innerWidth : 1440;
  const height = typeof innerHeight === 'number' ? innerHeight : 1000;
  const sheetWidth = mobile ? Math.min(680, width - 20) - 46 : Math.min(1200, width - 80) / 2 - 100;
  const textHeight = Math.max(120, height - (immersive ? (mobile ? 205 : 260) : mobile ? 480 : 455));
  const budget = Math.max(140, Math.floor(sheetWidth / (size * .52)) * Math.floor(textHeight / (size * 1.65)));
  const pages = []; let current = [], used = 0;
  const next = () => { if (current.length) pages.push(current); current=[]; used=0; };
  for (const block of blocks) {
    if (block.type === 'heading' || block.type === 'code') {
      const cost = block.text.length + (block.type === 'heading' ? 75 : 40);
      if (current.length && used + Math.min(cost, budget) > budget && !(block.type === 'code' && current.every(b => b.type === 'heading'))) next();
      current.push(block); used += cost;
      continue;
    }
    let rest = block.text.trim();
    while (rest) {
      let available = budget - used - 20;
      if (available < 70 && current.length) {
        if (current.every(b => b.type === 'heading')) available=Math.max(50,available);
        else { next(); available=budget-20; }
      }
      let cut = Math.min(rest.length, available);
      if (cut < rest.length) {
        const boundary = rest.lastIndexOf(' ', cut);
        if (boundary > 20) cut = boundary;
      }
      if (cut <= 0) { next(); continue; }
      const text = rest.slice(0, cut).trim();
      current.push({ ...block, text }); used += text.length + 20;
      rest = rest.slice(cut).trim();
      if (rest) next();
    }
  }
  if (current.length) pages.push(current);
  return pages.length ? pages : [[{ type:'paragraph', text:'Abra o artigo original para continuar a leitura.' }]];
}
