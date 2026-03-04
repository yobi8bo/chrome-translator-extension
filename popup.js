// popup.js - Translator API popup logic (bidirectional EN↔ZH)

const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const notSupported = document.getElementById('notSupported');
const mainUI = document.getElementById('mainUI');
const inputText = document.getElementById('inputText');
const charCount = document.getElementById('charCount');
const translateBtn = document.getElementById('translateBtn');
const clearBtn = document.getElementById('clearBtn');
const resultBox = document.getElementById('resultBox');
const copyBtn = document.getElementById('copyBtn');
const errorMsg = document.getElementById('errorMsg');
const progressWrap = document.getElementById('progressWrap');
const progressBar = document.getElementById('progressBar');
const progressPct = document.getElementById('progressPct');
const pageTranslateBtn = document.getElementById('pageTranslateBtn');
const sourceLangBadge = document.getElementById('sourceLangBadge');
const targetLangBadge = document.getElementById('targetLangBadge');
const swapBtn = document.getElementById('swapBtn');

let translators = {};
let isTranslating = false;
let modelStates = {};

let sourceLanguage = 'en';
let targetLanguage = 'zh';

function getLangKey() { return `${sourceLanguage}-${targetLanguage}`; }

// ---------- Direction UI ----------
function updateDirectionUI() {
  if (sourceLanguage === 'en') {
    sourceLangBadge.textContent = '🇬🇧 英语 (EN)';
    sourceLangBadge.className = 'lang-badge';
    targetLangBadge.textContent = '🇨🇳 中文 (ZH)';
    targetLangBadge.className = 'lang-badge target';
    inputText.placeholder = '在此输入英文，点击翻译按钮…';
    pageTranslateBtn.textContent = '翻译当前页面选中文字（英→中）';
  } else {
    sourceLangBadge.textContent = '🇨🇳 中文 (ZH)';
    sourceLangBadge.className = 'lang-badge source-zh';
    targetLangBadge.textContent = '🇬🇧 英语 (EN)';
    targetLangBadge.className = 'lang-badge target-en';
    inputText.placeholder = '在此输入中文，点击翻译按钮…';
    pageTranslateBtn.textContent = '翻译当前页面选中文字（中→英）';
  }
}

swapBtn.addEventListener('click', () => {
  [sourceLanguage, targetLanguage] = [targetLanguage, sourceLanguage];
  updateDirectionUI();
  // Swap: put result into input
  const curResult = resultBox.dataset.result || '';
  if (curResult) {
    inputText.value = curResult;
    charCount.textContent = `${inputText.value.length} / 2000`;
  }
  resultBox.dataset.result = '';
  resultBox.classList.add('empty');
  resultBox.textContent = '翻译结果将显示在此处…';
  copyBtn.style.display = 'none';
  clearMsg();
  initDirection();
});

// ---------- Init ----------
async function init() {
  if (!('Translator' in self)) {
    setStatus('error', '浏览器不支持 Translator API');
    notSupported.classList.add('show');
    mainUI.style.display = 'none';
    return;
  }
  await initDirection();
}

async function initDirection() {
  const key = getLangKey();
  const state = modelStates[key] || 'unknown';

  if (state === 'ready') {
    setStatus('ready', '翻译引擎就绪 · Chrome 内置 AI');
    translateBtn.disabled = false;
    translateBtn.textContent = '⚡ 翻译';
    return;
  }

  setStatus('loading', '检查模型可用性…');
  translateBtn.disabled = true;

  try {
    const availability = await Translator.availability({ sourceLanguage, targetLanguage });
    modelStates[key] = availability;

    if (availability === 'unavailable') {
      setStatus('error', '不支持该翻译方向');
      showError(`当前设备不支持此翻译方向。\n可能原因：Chrome 版本低于 138，或未启用 Translator API Flag。`);
      translateBtn.disabled = true;
      return;
    }

    if (availability === 'available') {
      setStatus('loading', '正在初始化翻译引擎…');
      await createTranslator();
      return;
    }

    if (availability === 'downloadable' || availability === 'downloading') {
      setStatus('loading', '首次使用需下载语言模型');
      translateBtn.disabled = false;
      translateBtn.textContent = '⬇️ 点击下载并翻译';
      showInfo('首次使用需要下载语言模型（约数十 MB），\n点击「下载并翻译」按钮开始。');
      return;
    }
  } catch (err) {
    modelStates[key] = 'error';
    setStatus('error', '检查可用性失败');
    showError('检查 Translator API 失败：' + err.message);
  }
}

async function createTranslator() {
  clearMsg();
  const key = getLangKey();
  const src = sourceLanguage;
  const tgt = targetLanguage;

  try {
    translators[key] = await Translator.create({
      sourceLanguage: src,
      targetLanguage: tgt,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          const pct = Math.round(e.loaded * 100);
          progressWrap.classList.add('show');
          progressBar.style.width = pct + '%';
          progressPct.textContent = pct + '%';
          setStatus('loading', `正在下载语言模型… ${pct}%`);
        });
      },
    });

    await translators[key].ready;
    modelStates[key] = 'ready';
    progressWrap.classList.remove('show');
    setStatus('ready', '翻译引擎就绪 · Chrome 内置 AI');
    translateBtn.disabled = false;
    translateBtn.textContent = '⚡ 翻译';
  } catch (err) {
    modelStates[key] = 'error';
    setStatus('error', '模型加载失败');
    showError('加载翻译模型失败：' + err.message);
    translateBtn.disabled = false;
    translateBtn.textContent = '🔄 重试';
  }
}

// ---------- Main translate flow ----------
async function doTranslate() {
  const key = getLangKey();
  const state = modelStates[key] || 'unknown';

  if (state !== 'ready') {
    if (state === 'unavailable') {
      showError('翻译引擎不可用，请检查 Chrome 版本和 Flag 设置。');
      return;
    }
    translateBtn.disabled = true;
    translateBtn.textContent = '⬇️ 下载中…';
    await createTranslator();
    if ((modelStates[key] || 'unknown') !== 'ready') return;
    if (!inputText.value.trim()) return;
  }

  const text = inputText.value.trim();
  if (!text) {
    showError(sourceLanguage === 'en' ? '请先输入英文内容！' : '请先输入中文内容！');
    return;
  }
  if (isTranslating) return;

  isTranslating = true;
  clearMsg();
  translateBtn.disabled = true;
  translateBtn.textContent = '翻译中…';
  resultBox.classList.add('empty');
  resultBox.textContent = '正在翻译，请稍候…';
  resultBox.dataset.result = '';
  copyBtn.style.display = 'none';

  try {
    const result = await translators[key].translate(text);
    resultBox.classList.remove('empty');
    resultBox.textContent = result;
    resultBox.dataset.result = result;
    resultBox.appendChild(copyBtn);
    copyBtn.style.display = 'inline-block';
  } catch (err) {
    showError('翻译失败：' + err.message);
    resultBox.classList.add('empty');
    resultBox.textContent = '翻译失败，请重试。';
  } finally {
    isTranslating = false;
    translateBtn.disabled = false;
    translateBtn.textContent = '⚡ 翻译';
  }
}

// ---------- UI helpers ----------
function setStatus(type, text) {
  statusDot.className = 'status-dot ' + type;
  statusText.textContent = text;
}

function showError(msg) {
  errorMsg.style.background = '#fce4ec';
  errorMsg.style.borderColor = '#f48fb1';
  errorMsg.style.color = '#c62828';
  errorMsg.textContent = msg;
  errorMsg.classList.add('show');
}

function showInfo(msg) {
  errorMsg.style.background = '#e3f2fd';
  errorMsg.style.borderColor = '#90caf9';
  errorMsg.style.color = '#1565c0';
  errorMsg.textContent = msg;
  errorMsg.classList.add('show');
}

function clearMsg() {
  errorMsg.classList.remove('show');
  errorMsg.textContent = '';
}

// ---------- Events ----------
inputText.addEventListener('input', () => {
  charCount.textContent = `${inputText.value.length} / 2000`;
});

translateBtn.addEventListener('click', doTranslate);

inputText.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) doTranslate();
});

clearBtn.addEventListener('click', () => {
  inputText.value = '';
  charCount.textContent = '0 / 2000';
  resultBox.classList.add('empty');
  resultBox.textContent = '翻译结果将显示在此处…';
  resultBox.dataset.result = '';
  copyBtn.style.display = 'none';
  clearMsg();
});

copyBtn.addEventListener('click', () => {
  const text = resultBox.dataset.result || resultBox.textContent.replace('复制', '').trim();
  navigator.clipboard.writeText(text).then(() => {
    copyBtn.textContent = '✓ 已复制';
    setTimeout(() => { copyBtn.textContent = '复制'; }, 1500);
  });
});

pageTranslateBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  chrome.tabs.sendMessage(tab.id, { action: 'getSelectedText' }, async (response) => {
    if (chrome.runtime.lastError) {
      showError('无法与当前页面通信，请刷新页面后重试。');
      return;
    }
    if (response && response.text) {
      inputText.value = response.text.slice(0, 2000);
      charCount.textContent = `${inputText.value.length} / 2000`;
      clearMsg();
      doTranslate();
    } else {
      showError(sourceLanguage === 'en' ? '请先在页面上选中英文文字，然后点击此按钮。' : '请先在页面上选中中文文字，然后点击此按钮。');
    }
  });
});

// ---------- Start ----------
updateDirectionUI();
init();
