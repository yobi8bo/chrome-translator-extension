(() => {
  if (window.__AI_PAGE_TRANSLATOR_V4__) return;
  window.__AI_PAGE_TRANSLATOR_V4__ = true;

  const SKIP_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA',
    'INPUT', 'SELECT', 'OPTION', 'SVG', 'MATH', 'KBD', 'SAMP'
  ]);

  let settings = {
    sourceLanguage: 'en',
    targetLanguage: 'zh',
    selectionEnabled: true,
    translateMode: 'replace',
  };

  chrome.storage.local.get(['sourceLanguage', 'targetLanguage', 'selectionEnabled', 'translateMode'], (res) => {
    settings = { ...settings, ...res };
  });

  // Shadow DOM 划词悬浮译文卡片（支持拖拽移动 + 取消划词自动关闭）
  const host = document.createElement('div');
  host.id = 'ai-translator-selection-host';
  host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
  const shadow = host.attachShadow({ mode: 'open' });

  shadow.innerHTML = `
    <style>
      .fab {
        position: fixed;
        display: none;
        align-items: center;
        gap: 5px;
        padding: 5px 10px;
        border-radius: 999px;
        background: linear-gradient(135deg, #2563eb, #4f46e5);
        color: #fff;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
        font-size: 12px;
        font-weight: 600;
        border: none;
        cursor: pointer;
        box-shadow: 0 6px 18px rgba(37, 99, 235, 0.35);
        pointer-events: auto;
        user-select: none;
      }
      .popover {
        position: fixed;
        display: none;
        width: 320px;
        max-width: calc(100vw - 24px);
        background: #ffffff;
        color: #0f172a;
        border: 1px solid #e2e8f0;
        border-radius: 12px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.18);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", sans-serif;
        font-size: 12.5px;
        line-height: 1.5;
        pointer-events: auto;
        overflow: hidden;
      }
      .pop-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: #f8fafc;
        border-bottom: 1px solid #e2e8f0;
        font-size: 11.5px;
        color: #475569;
        cursor: grab;
        user-select: none;
        touch-action: none;
      }
      .pop-head.dragging {
        cursor: grabbing;
        background: #eff6ff;
      }
      .pop-title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-weight: 600;
      }
      .drag-hint {
        font-size: 10.5px;
        color: #94a3b8;
        font-weight: 400;
      }
      .close-btn {
        border: none;
        background: transparent;
        color: #64748b;
        cursor: pointer;
        font-size: 15px;
        line-height: 1;
        padding: 0 2px;
      }
      .close-btn:hover {
        color: #0f172a;
      }
      .pop-body {
        padding: 10px 12px;
        white-space: pre-wrap;
        word-break: break-word;
        max-height: 200px;
        overflow-y: auto;
      }
    </style>
    <button class="fab" id="fab" type="button">译</button>
    <div class="popover" id="popover">
      <div class="pop-head" id="popHead" title="按住拖动翻译框">
        <div class="pop-title">
          <span id="popMeta">AI 划词翻译</span>
          <span class="drag-hint">按住拖动</span>
        </div>
        <button class="close-btn" id="closeBtn" type="button" title="关闭">×</button>
      </div>
      <div class="pop-body" id="popBody"></div>
    </div>
  `;

  document.documentElement.appendChild(host);

  const fab = shadow.getElementById('fab');
  const popover = shadow.getElementById('popover');
  const popHead = shadow.getElementById('popHead');
  const popMeta = shadow.getElementById('popMeta');
  const popBody = shadow.getElementById('popBody');
  const closeBtn = shadow.getElementById('closeBtn');

  let currentSelectionText = '';
  let isDragging = false;
  let userMovedPopover = false;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  function hideSelectionUI() {
    fab.style.display = 'none';
    popover.style.display = 'none';
    isDragging = false;
    userMovedPopover = false;
    popHead.classList.remove('dragging');
  }

  function clampPopoverPosition(left, top) {
    const rect = popover.getBoundingClientRect();
    const width = rect.width || 320;
    const height = rect.height || 120;
    const margin = 12;
    const maxLeft = Math.max(margin, window.innerWidth - width - margin);
    const maxTop = Math.max(margin, window.innerHeight - height - margin);
    return {
      left: Math.min(maxLeft, Math.max(margin, left)),
      top: Math.min(maxTop, Math.max(margin, top)),
    };
  }

  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    hideSelectionUI();
  });

  // 拖拽移动翻译框
  popHead.addEventListener('pointerdown', (e) => {
    if (e.target === closeBtn) return;
    if (e.button !== 0) return;

    const rect = popover.getBoundingClientRect();
    isDragging = true;
    userMovedPopover = true;
    dragOffsetX = e.clientX - rect.left;
    dragOffsetY = e.clientY - rect.top;
    popHead.classList.add('dragging');
    popHead.setPointerCapture(e.pointerId);
    e.preventDefault();
  });

  popHead.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const pos = clampPopoverPosition(e.clientX - dragOffsetX, e.clientY - dragOffsetY);
    popover.style.left = `${pos.left}px`;
    popover.style.top = `${pos.top}px`;
  });

  function stopDragging(e) {
    if (!isDragging) return;
    isDragging = false;
    popHead.classList.remove('dragging');
    if (e && popHead.hasPointerCapture && popHead.hasPointerCapture(e.pointerId)) {
      popHead.releasePointerCapture(e.pointerId);
    }
  }

  popHead.addEventListener('pointerup', stopDragging);
  popHead.addEventListener('pointercancel', stopDragging);

  // 取消划词时自动关闭翻译框（鼠标点击空白/非划词区域、键盘取消、滚动时若未选区）
  function checkSelectionAndSync() {
    if (isDragging) return;
    if (!settings.selectionEnabled) {
      hideSelectionUI();
      return;
    }

    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : '';

    if (!text || text.length < 1 || text.length > 2000 || !sel.rangeCount) {
      hideSelectionUI();
      currentSelectionText = '';
      return;
    }

    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      hideSelectionUI();
      currentSelectionText = '';
      return;
    }

    // 如果选区文本发生变化，重置手动拖拽状态并关闭旧翻译框
    if (text !== currentSelectionText) {
      popover.style.display = 'none';
      userMovedPopover = false;
    }

    currentSelectionText = text;
    if (popover.style.display !== 'block') {
      const left = Math.min(window.innerWidth - 56, Math.max(12, rect.right - 14));
      const top = Math.max(12, rect.top - 36);
      fab.style.left = `${left}px`;
      fab.style.top = `${top}px`;
      fab.style.display = 'flex';
    }
  }

  document.addEventListener('mouseup', (e) => {
    if (e.composedPath().includes(host)) return;
    setTimeout(checkSelectionAndSync, 10);
  });

  document.addEventListener('selectionchange', () => {
    if (isDragging) return;
    const sel = window.getSelection();
    const text = sel ? sel.toString().trim() : '';
    if (!text && popover.style.display === 'block') {
      hideSelectionUI();
      currentSelectionText = '';
    } else if (!text && fab.style.display === 'flex') {
      fab.style.display = 'none';
      currentSelectionText = '';
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideSelectionUI();
    }
  });

  window.addEventListener('resize', () => {
    if (popover.style.display === 'block') {
      const rect = popover.getBoundingClientRect();
      const pos = clampPopoverPosition(rect.left, rect.top);
      popover.style.left = `${pos.left}px`;
      popover.style.top = `${pos.top}px`;
    }
  });

  fab.addEventListener('click', async () => {
    const text = currentSelectionText;
    if (!text) return;

    const fabRect = fab.getBoundingClientRect();
    fab.style.display = 'none';

    if (!userMovedPopover) {
      const pos = clampPopoverPosition(fabRect.left, fabRect.bottom + 8);
      popover.style.left = `${pos.left}px`;
      popover.style.top = `${pos.top}px`;
    }
    popover.style.display = 'block';
    popMeta.textContent = `${settings.sourceLanguage} → ${settings.targetLanguage}`;
    popBody.textContent = '正在翻译...';

    if (!('Translator' in self)) {
      popBody.textContent = '当前浏览器不支持 Translator API（需桌面版 Chrome 138+）。';
      return;
    }

    try {
      const options = {
        sourceLanguage: settings.sourceLanguage,
        targetLanguage: settings.targetLanguage,
      };
      if (options.sourceLanguage === options.targetLanguage) {
        popBody.textContent = text;
        return;
      }
      const availability = await Translator.availability(options);
      if (availability === 'unavailable') {
        popBody.textContent = '该语言对暂不支持本地翻译。';
        return;
      }

      const translator = await Translator.create({
        ...options,
        monitor(m) {
          m.addEventListener('downloadprogress', (ev) => {
            popBody.textContent = `正在下载语言包: ${Math.round(ev.loaded * 100)}%`;
          });
        },
      });

      popBody.textContent = '';
      const stream = translator.translateStreaming(text);
      for await (const chunk of stream) {
        popBody.textContent += chunk;
      }
    } catch (err) {
      popBody.textContent = `翻译失败：${err.message}`;
    }
  });

  // 整页翻译与还原
  const replacedNodes = new Map();
  const insertedNodes = [];
  let isTranslating = false;

  function notifyProgress(text, percent = null, done = false) {
    try {
      chrome.runtime.sendMessage({ type: 'TRANSLATE_PROGRESS', text, percent, done });
    } catch (_) {}
  }

  function isVisibleTextNode(node) {
    const parent = node.parentElement;
    if (!parent || parent === host || parent.closest('[data-ai-translated-block="1"]')) return false;

    let el = parent;
    while (el && el !== document.body) {
      if (SKIP_TAGS.has(el.tagName)) return false;
      el = el.parentElement;
    }

    const text = node.nodeValue ? node.nodeValue.trim() : '';
    if (!text || text.length < 2) return false;
    if (/^[0-9\s.,:;!?\-+*/=(){}[\]<>|@#%^&~`]+$/.test(text)) return false;

    const style = window.getComputedStyle(parent);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    return true;
  }

  function collectTextNodes() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return isVisibleTextNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      },
    });
    const nodes = [];
    let cur;
    while ((cur = walker.nextNode())) nodes.push(cur);
    return nodes;
  }

  function restorePage() {
    replacedNodes.forEach((orig, node) => {
      if (node && node.parentNode) node.nodeValue = orig;
    });
    replacedNodes.clear();

    while (insertedNodes.length) {
      const el = insertedNodes.pop();
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
  }

  async function translatePage({ sourceLanguage, targetLanguage, mode }) {
    if (isTranslating) return;
    if (!('Translator' in self)) {
      notifyProgress('当前浏览器不支持 Translator API（需 Chrome 138+）', 0, true);
      return;
    }

    isTranslating = true;
    try {
      const options = { sourceLanguage, targetLanguage };
      const availability = await Translator.availability(options);
      if (availability === 'unavailable') {
        notifyProgress('该语言对或当前环境不支持本地翻译', 0, true);
        return;
      }

      const translator = await Translator.create({
        ...options,
        monitor(m) {
          m.addEventListener('downloadprogress', (e) => {
            notifyProgress('正在下载本地语言包...', Math.round(e.loaded * 100), false);
          });
        },
      });

      restorePage();
      const nodes = collectTextNodes();
      if (!nodes.length) {
        notifyProgress('未检测到可翻译文本', 100, true);
        return;
      }

      let doneCount = 0;
      const total = nodes.length;
      for (const node of nodes) {
        const originalText = node.nodeValue;
        const trimmed = originalText.trim();
        try {
          const usage = await translator.measureInputUsage(trimmed);
          if (usage <= translator.inputQuota) {
            const translated = await translator.translate(trimmed);
            if (translated && translated.trim() && translated.trim() !== trimmed) {
              if (mode === 'bilingual') {
                const span = document.createElement('span');
                span.setAttribute('data-ai-translated-block', '1');
                span.style.cssText = 'display:inline;margin-left:0.35em;padding:0 0.25em;border-radius:3px;background:rgba(37,99,235,0.08);color:inherit;font-size:0.96em;';
                span.textContent = translated;
                if (node.parentNode) {
                  node.parentNode.insertBefore(span, node.nextSibling);
                  insertedNodes.push(span);
                }
              } else {
                replacedNodes.set(node, originalText);
                const leading = originalText.match(/^\s*/)[0];
                const trailing = originalText.match(/\s*$/)[0];
                node.nodeValue = `${leading}${translated}${trailing}`;
              }
            }
          }
        } catch (_) {}

        doneCount += 1;
        if (doneCount % 3 === 0 || doneCount === total) {
          notifyProgress(`正在翻译网页 (${doneCount}/${total})`, Math.round((doneCount / total) * 100), doneCount === total);
        }
      }
      notifyProgress(`翻译完成（共 ${total} 处）`, 100, true);
    } catch (error) {
      notifyProgress(`翻译失败：${error.message}`, 0, true);
    } finally {
      isTranslating = false;
    }
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.action) return;
    if (msg.action === 'UPDATE_SETTINGS') {
      settings = {
        sourceLanguage: msg.sourceLanguage ?? settings.sourceLanguage,
        targetLanguage: msg.targetLanguage ?? settings.targetLanguage,
        selectionEnabled: typeof msg.selectionEnabled === 'boolean' ? msg.selectionEnabled : settings.selectionEnabled,
        translateMode: msg.translateMode ?? settings.translateMode,
      };
      if (!settings.selectionEnabled) hideSelectionUI();
    } else if (msg.action === 'START_TRANSLATE') {
      translatePage(msg);
    } else if (msg.action === 'RESTORE_PAGE') {
      restorePage();
    }
  });
})();
