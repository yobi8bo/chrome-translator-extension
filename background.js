// background.js - Service worker for Chrome extension

// Create context menus on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'translateEnZh',
    title: '🌐 翻译选中文字（英→中）',
    contexts: ['selection'],
  });
  chrome.contextMenus.create({
    id: 'translateZhEn',
    title: '🌐 翻译选中文字（中→英）',
    contexts: ['selection'],
  });
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'translateEnZh' && info.selectionText) {
    chrome.tabs.sendMessage(tab.id, {
      action: 'translateAndShow',
      text: info.selectionText.trim(),
      sourceLanguage: 'en',
      targetLanguage: 'zh',
    });
  }
  if (info.menuItemId === 'translateZhEn' && info.selectionText) {
    chrome.tabs.sendMessage(tab.id, {
      action: 'translateAndShow',
      text: info.selectionText.trim(),
      sourceLanguage: 'zh',
      targetLanguage: 'en',
    });
  }
});
