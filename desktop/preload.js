const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('diamondDesktop', {
  platform: process.platform
});
