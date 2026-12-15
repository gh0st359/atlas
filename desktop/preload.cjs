const { contextBridge, ipcRenderer, webUtils } = require("electron");
contextBridge.exposeInMainWorld("atlas", {
  platform: process.platform,
  call: (name, data) => {
    if (name === "attach-picked") throw Error("Select local files first.");
    return ipcRenderer.invoke("atlas", name, data);
  },
  attach: (files) =>
    ipcRenderer.invoke(
      "atlas",
      "attach-picked",
      files.map((file) => webUtils.getPathForFile(file)),
    ),
  subscribe: (fn) => {
    const listener = (_, event) => fn(event);
    ipcRenderer.on("atlas:event", listener);
    return () => ipcRenderer.removeListener("atlas:event", listener);
  },
});
