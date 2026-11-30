const extApi = globalThis.browser ?? globalThis.chrome;

extApi?.runtime?.onInstalled?.addListener((details) => {
  if (details?.reason !== "install") return;
  try {
    extApi?.tabs?.create?.({
      url: "https://changemyhost.com/extension/welcome/",
    });
  } catch {
    // Ignore tab creation restrictions on restricted browser profiles.
  }
});
