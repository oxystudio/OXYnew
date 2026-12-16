const api = typeof browser !== 'undefined' ? browser : chrome;
const toggle = document.getElementById('toggle');

api.storage.local.get({ enabled: true }, (res) => {
  toggle.checked = res.enabled;
});

toggle.addEventListener('change', () => {
  const enabled = toggle.checked;
  api.storage.local.set({ enabled });

  api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]?.id) {
      api.tabs.sendMessage(tabs[0].id, { type: 'SET_ENABLED', enabled });
    }
  });
});
