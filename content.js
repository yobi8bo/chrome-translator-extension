// content.js - Content script for inline page translation

let tooltipEl = null;
let translators = {}; // keyed by 'en-zh' or 'zh-en'
let translatorStates = {}; // keyed by 'en-zh' or 'zh-en'

function getLangPairKey(src, tgt) { return `${src}-${tgt}`; }

// ---------- Translator: lazy init inside user interaction ----------
async function getTranslator(sourceLanguage, targetLanguage) {
  const key = getLangPairKey(sourceLanguage, targetLanguage);
  const state = translatorStates[key] || 'unknown';

  if (state === 'ready') return translators[key];
  if (state === 'unavailable' || state === 'error') return null;

  if (!('Translator' in self)) {
    translatorStates[key] = 'unavailable';
    return null;
  }

  try {
    if (state === 'unknown') {
      const availability = await Translator.availability({ sourceLanguage, targetLanguage });
      translatorStates[key] = availability;
      if (availability === 'unavailable') return null;
    }

    // This is called inside a context menu click (user gesture) so create() is allowed
    translators[key] = await Translator.create({
      sourceLanguage,
      targetLanguage,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          const pct = Math.round(e.loaded * 100);
          updateTooltipLoading(`正在下载语言模型… ${pct}%`);
        });
      },
    });
    await translators[key].ready;
    translatorStates[key] = 'ready';
    return translators[key];
  } catch (e) {
    translatorStates[key] = 'error';
    console.warn('[AI翻译器] 初始化失败:', e);
    return null;
  }
}

// ---------- Tooltip ----------
function showTooltip(text, x, y, sourceLanguage, targetLanguage) {
  removeTooltip();

  const isEnZh = sourceLanguage === 'en';
  const label = isEnZh ? 'AI 翻译 (EN→ZH)' : 'AI 翻译 (ZH→EN)';

  tooltipEl = document.createElement('div');
  tooltipEl.className = 'ai-translator-tooltip';
  tooltipEl.innerHTML = `
    <div class="ai-tr-header">
      <span class="ai-tr-icon">🌐</span>
      <span class="ai-tr-label">${label}</span>
      <button class="ai-tr-close" title="关闭">✕</button>
    </div>
    <div class="ai-tr-body">
      <div class="ai-tr-loading" id="ai-tr-loading-msg">正在初始化翻译引擎…</div>
    </div>
  `;

  const padding = 10;
  tooltipEl.style.left = Math.min(x, window.innerWidth - 340 + window.scrollX) + 'px';
  tooltipEl.style.top = (y + padding) + 'px';

  document.body.appendChild(tooltipEl);
  tooltipEl.querySelector('.ai-tr-close').addEventListener('click', removeTooltip);

  translateForTooltip(text, sourceLanguage, targetLanguage);
}

function updateTooltipLoading(msg) {
  const el = document.getElementById('ai-tr-loading-msg');
  if (el) el.textContent = msg;
}

async function translateForTooltip(text, sourceLanguage, targetLanguage) {
  if (!tooltipEl) return;
  const body = tooltipEl.querySelector('.ai-tr-body');

  try {
    const t = await getTranslator(sourceLanguage, targetLanguage);
    if (!tooltipEl) return;

    if (!t) {
      body.innerHTML = '<div class="ai-tr-error">⚠️ 浏览器不支持 Translator API，请升级 Chrome 至 138+</div>';
      return;
    }

    updateTooltipLoading('正在翻译…');
    const result = await t.translate(text.slice(0, 500));
    if (!tooltipEl) return;

    body.innerHTML = `
      <div class="ai-tr-result">${escapeHtml(result)}</div>
      <div class="ai-tr-footer">
        <span class="ai-tr-source">Chrome 内置 AI · 本地运行</span>
        <button class="ai-tr-copy">复制</button>
      </div>
    `;
    body.querySelector('.ai-tr-copy').addEventListener('click', () => {
      navigator.clipboard.writeText(result);
      body.querySelector('.ai-tr-copy').textContent = '✓ 已复制';
    });
  } catch (err) {
    if (tooltipEl) {
      body.innerHTML = `<div class="ai-tr-error">翻译失败: ${escapeHtml(err.message)}</div>`;
    }
  }
}

function removeTooltip() {
  if (tooltipEl) {
    tooltipEl.remove();
    tooltipEl = null;
  }
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// ---------- Message handler ----------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === 'getSelectedText') {
    const selected = window.getSelection().toString().trim();
    sendResponse({ text: selected });
    return true;
  }

  if (msg.action === 'translateAndShow') {
    const selection = window.getSelection();
    let x = window.scrollX + 200, y = window.scrollY + 200;
    if (selection && selection.rangeCount > 0) {
      const rect = selection.getRangeAt(0).getBoundingClientRect();
      x = rect.left + window.scrollX;
      y = rect.bottom + window.scrollY;
    }
    const src = msg.sourceLanguage || 'en';
    const tgt = msg.targetLanguage || 'zh';
    showTooltip(msg.text, x, y, src, tgt);
  }
});

document.addEventListener('mousedown', (e) => {
  if (tooltipEl && !tooltipEl.contains(e.target)) {
    removeTooltip();
  }
});
