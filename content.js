const api = typeof browser !== 'undefined' ? browser : chrome;

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'TEXTAREA', 'INPUT', 'SVG']);
const translatedNodes = new WeakSet();
let pendingNodes = new Set();
let flushTimer = null;
let isEnabled = true;

function needsTranslation(text) {
  const trimmed = text.trim();
  if (trimmed.length < 2) return false;
  return /[a-zA-Z\u00C0-\u024F\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]/.test(trimmed);
}

function collectTextNodes(root) {
  if (!root || SKIP_TAGS.has(root.nodeName)) return;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (translatedNodes.has(node)) return NodeFilter.FILTER_REJECT;
      if (!node.parentElement || SKIP_TAGS.has(node.parentElement.tagName)) {
        return NodeFilter.FILTER_REJECT;
      }
      if (!needsTranslation(node.nodeValue)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });

  let current;
  while ((current = walker.nextNode())) {
    pendingNodes.add(current);
  }
  scheduleFlush();
}

function scheduleFlush() {
  if (flushTimer || !isEnabled) return;
  flushTimer = setTimeout(flushQueue, 350);
}

async function flushQueue() {
  flushTimer = null;
  if (!isEnabled || pendingNodes.size === 0) return;

  const nodes = Array.from(pendingNodes);
  pendingNodes.clear();

  const batches = [];
  let currentBatch = [];
  let currentLen = 0;

  for (const node of nodes) {
    if (!node.isConnected) continue;
    const text = node.nodeValue.trim();
    if (currentLen + text.length > 1000 && currentBatch.length > 0) {
      batches.push(currentBatch);
      currentBatch = [];
      currentLen = 0;
    }
    currentBatch.push({ node, text });
    currentLen += text.length;
  }
  if (currentBatch.length > 0) batches.push(currentBatch);

  for (const batch of batches) {
    const texts = batch.map(item => item.text);
    try {
      const response = await new Promise((resolve) => {
        api.runtime.sendMessage({ type: 'TRANSLATE_BATCH', texts }, resolve);
      });

      if (response && response.ok && response.translations) {
        batch.forEach((item, idx) => {
          const translated = response.translations[idx];
          if (translated && item.node.isConnected) {
            item.node.nodeValue = item.node.nodeValue.replace(item.text, translated);
            translatedNodes.add(item.node);
          }
        });
      }
    } catch (e) {
      console.warn('AutoRu Translator:', e);
    }
  }
}

const observer = new MutationObserver((mutations) => {
  if (!isEnabled) return;
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        if (!translatedNodes.has(node) && needsTranslation(node.nodeValue)) {
          pendingNodes.add(node);
          scheduleFlush();
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        collectTextNodes(node);
      }
    }
  }
});

api.storage.local.get({ enabled: true }, (res) => {
  isEnabled = res.enabled;
  if (isEnabled) {
    collectTextNodes(document.body);
  }
  observer.observe(document.body, { childList: true, subtree: true });
});

api.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'SET_ENABLED') {
    isEnabled = msg.enabled;
    if (isEnabled) collectTextNodes(document.body);
  }
});
