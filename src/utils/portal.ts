/**
 * Resolves the safe top-level portal target for all modals, bottom sheets,
 * dialogs, and full-screen overlays.
 *
 * - Inside the desktop Pixel 8a preview, mounts inside `#ca-phone-viewport` so
 *   overlays cover the simulated phone screen cleanly (including nav/status bars)
 *   without escaping onto the desktop backdrop or getting trapped inside scroll areas.
 * - Inside the native Android WebView APK, `#ca-phone-viewport` does not exist,
 *   so overlays mount directly onto `document.body` immune to any transformed ancestor.
 */
export function getOverlayContainer(): {target: HTMLElement; isContained: boolean} | null {
  if (typeof document === 'undefined') return null;
  const phoneViewport = document.getElementById('ca-phone-viewport');
  if (phoneViewport) {
    return {target: phoneViewport, isContained: true};
  }
  return {target: document.body, isContained: false};
}
