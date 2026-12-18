const sourceLangEl = document.getElementById('sourceLang');
const targetLangEl = document.getElementById('targetLang');
const swapBtn = document.getElementById('swapBtn');
const modeReplaceBtn = document.getElementById('modeReplace');
const modeBilingualBtn = document.getElementById('modeBilingual');
const selectionToggle = document.getElementById('selectionToggle');
const translatePageBtn = document.getElementById('translatePageBtn');
const restorePageBtn = document.getElementById('restorePageBtn');
const statusBox = document.getElementById('statusBox');
const statusMsg = document.getElementById('statusMsg');
const statusPct = document.getElementById('statusPct');
const progressFill = document.getElementById('progressFill');
const quickInput = document.getElementById('quickInput');
const quickTranslateBtn = document.getElementById('quickTranslateBtn');
const quickResult = document.getElementById('quickResult');

let currentMode = 'replace';

function setMode(mode) {
  currentMode = mode;
  modeReplaceBtn.classList.toggle('active', mode === 'replace');
  modeBilingualBtn.classList.toggle('active', mode === 'bilingual');
  chrome.storage.local.set({ translateMode: mode });
}

function showStatus(message, percent = null) {
  statusBox.classList.add('show');
  statusMsg.textContent = message;
  if (percent !== null) {
    const p = Math.max(0, Math.min(100, Math.round(percent)));
    statusPct.textContent = `${p}%`;
    progressFill.style.width = `${p}%`;
  } else {
    statusPct.textContent = '';
    progressFill.style.width = '100%';
  }
}

async function broadcastSettings() {
  const payload = {
    sourceLanguage: sourceLangEl.value,
    targetLanguage: targetLangEl.value,
    selectionEnabled: selectionToggle.checked,
    translateMode: currentMode,
  };
  chrome.storage.local.set(payload);

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.id) {
      await chrome.tabs.sendMessage(tab.id, { action: 'UPDATE_SETTINGS', ...payload });
    }
  } catch (_) {}
}

chrome.storage.local.get(['sourceLanguage', 'targetLanguage', 'translateMode', 'selectionEnabled'], (res) => {
  if (res.sourceLanguage) sourceLangEl.value = res.sourceLanguage;
  if (res.targetLanguage) targetLangEl.value = res.targetLanguage;
  if (res.translateMode) setMode(res.translateMode);
  if (typeof res.selectionEnabled === 'boolean') selectionToggle.checked = res.selectionEnabled;
});

sourceLangEl.addEventListener('change', broadcastSettings);
targetLangEl.addEventListener('change', broadcastSettings);
selectionToggle.addEventListener('change', broadcastSettings);

swapBtn.addEventListener('click', () => {
  const temp = sourceLangEl.value;
  sourceLangEl.value = targetLangEl.value;
  targetLangEl.value = temp;
  broadcastSettings();
});

modeReplaceBtn.addEventListener('click', () => {
  setMode('replace');
  broadcastSettings();
});

modeBilingualBtn.addEventListener('click', () => {
  setMode('bilingual');
  broadcastSettings();
});

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.type === 'TRANSLATE_PROGRESS') {
    showStatus(msg.text, typeof msg.percent === 'number' ? msg.percent : null);
    if (msg.done) {
      translatePageBtn.disabled = false;
    }
  }
});

translatePageBtn.addEventListener('click', async () => {
  const sourceLanguage = sourceLangEl.value;
  const targetLanguage = targetLangEl.value;

  if (sourceLanguage === targetLanguage) {
    showStatus('源语言与目标语言相同');
    return;
  }

  translatePageBtn.disabled = true;
  showStatus('正在初始化整页翻译...', 0);

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) {
      showStatus('未找到当前标签页');
      translatePageBtn.disabled = false;
      return;
    }

    await chrome.tabs.sendMessage(tab.id, {
      action: 'START_TRANSLATE',
      sourceLanguage,
      targetLanguage,
      mode: currentMode,
    });
  } catch (err) {
    showStatus(`无法在此页面运行：${err.message || '受限页面'}`);
    translatePageBtn.disabled = false;
  }
});

restorePageBtn.addEventListener('click', async () => {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;
    await chrome.tabs.sendMessage(tab.id, { action: 'RESTORE_PAGE' });
    showStatus('已还原页面原文', 100);
  } catch (err) {
    showStatus(`还原失败：${err.message || '请刷新页面'}`);
  }
});

quickTranslateBtn.addEventListener('click', async () => {
  const text = quickInput.value.trim();
  const sourceLanguage = sourceLangEl.value;
  const targetLanguage = targetLangEl.value;

  if (!text) return;
  if (sourceLanguage === targetLanguage) {
    quickResult.textContent = text;
    quickResult.classList.add('show');
    return;
  }

  if (!('Translator' in self)) {
    quickResult.textContent = '当前浏览器不支持 Translator API（需桌面版 Chrome 138+）。';
    quickResult.classList.add('show');
    return;
  }

  quickTranslateBtn.disabled = true;
  quickResult.textContent = '';
  quickResult.classList.add('show');

  try {
    const options = { sourceLanguage, targetLanguage };
    const availability = await Translator.availability(options);
    if (availability === 'unavailable') {
      quickResult.textContent = '该语言对或当前环境暂不支持本地翻译。';
      return;
    }

    const translator = await Translator.create({
      ...options,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          showStatus('正在下载语言包...', Math.round(e.loaded * 100));
        });
      },
    });

    const usage = await translator.measureInputUsage(text);
    if (usage > translator.inputQuota) {
      quickResult.textContent = `文本超出单次配额上限（${usage}/${translator.inputQuota}），请缩短文本。`;
      return;
    }

    const stream = translator.translateStreaming(text);
    for await (const chunk of stream) {
      quickResult.textContent += chunk;
    }
    showStatus('快捷翻译完成', 100);
  } catch (error) {
    quickResult.textContent = `翻译出错：${error.message}`;
  } finally {
    quickTranslateBtn.disabled = false;
  }
});
