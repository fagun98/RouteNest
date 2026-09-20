import type { IframeStatus } from "../contracts/adapter-detection";

export function detectIframeStatus(
  container: HTMLElement | null,
): IframeStatus {
  if (!container) return document.querySelector("iframe") ? "unknown" : "none";
  const frame = container.matches("iframe")
    ? (container as HTMLIFrameElement)
    : container.querySelector<HTMLIFrameElement>("iframe");
  if (!frame) return "none";
  try {
    const frameUrl = new URL(frame.src || "about:blank", location.href);
    if (frameUrl.protocol === "about:" || frameUrl.origin === location.origin) {
      void frame.contentDocument?.documentElement;
      return "same-origin";
    }
    return "cross-origin";
  } catch {
    return "unknown";
  }
}
