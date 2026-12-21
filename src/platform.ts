// Vite sets this flag once for each entry point. Unlike isTauri(), it also
// identifies the desktop UI when its tests run outside the native WebView.
export const webBuild = import.meta.env.VITE_GOREF_WEB as boolean
