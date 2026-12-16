const api = typeof browser !== 'undefined' ? browser : chrome;

api.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === 'TRANSLATE_BATCH') {
    translateTexts(request.texts)
      .then(translations => sendResponse({ ok: true, translations }))
      .catch(err => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});

async function translateTexts(texts) {
  const separator = '\n§§§\n';
  const joined = texts.map(t => t.replace(/\n+/g, ' ')).join(separator);

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t&q=${encodeURIComponent(joined)}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const data = await res.json();
  const fullTranslated = data[0].map(part => part[0]).join('');
  const parts = fullTranslated.split(/\s*§§§\s*/);

  if (parts.length === texts.length) {
    return parts;
  }

  return Promise.all(
    texts.map(async (text) => {
      const singleUrl = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t&q=${encodeURIComponent(text)}`;
      const r = await fetch(singleUrl);
      const d = await r.json();
      return d[0].map(p => p[0]).join('');
    })
  );
}
