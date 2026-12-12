const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("atlas", {
  platform: process.platform,
  call: (name, data) => ipcRenderer.invoke("atlas", name, data),
  subscribe: (fn) => {
    const listener = (_, event) => fn(event);
    ipcRenderer.on("atlas:event", listener);
    return () => ipcRenderer.removeListener("atlas:event", listener);
  },
});
