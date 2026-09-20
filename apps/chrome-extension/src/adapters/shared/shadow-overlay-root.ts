export const OVERLAY_ROOT_ID = "routenest-map-overlay-root";

export function createShadowOverlayRoot(container: HTMLElement) {
  document.getElementById(OVERLAY_ROOT_ID)?.remove();
  const root = document.createElement("div");
  root.id = OVERLAY_ROOT_ID;
  root.dataset.routenestOverlayRoot = "true";
  root.setAttribute("aria-hidden", "true");
  Object.assign(root.style, {
    position: "fixed",
    pointerEvents: "none",
    overflow: "hidden",
    zIndex: "450",
    contain: "strict",
  });
  const shadow = root.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = `
    :host { all: initial; pointer-events: none !important; }
    .map { position: absolute; inset: 0; pointer-events: none !important; }
    .map canvas { pointer-events: none !important; }
    .map .maplibregl-canvas { position: absolute; inset: 0; }
    .map .maplibregl-canvas-container { position: absolute; inset: 0; }
  `;
  const mapContainer = document.createElement("div");
  mapContainer.className = "map";
  shadow.append(style, mapContainer);
  document.documentElement.append(root);

  const position = () => {
    const rect = container.getBoundingClientRect();
    Object.assign(root.style, {
      left: `${rect.left}px`,
      top: `${rect.top}px`,
      width: `${Math.max(0, rect.width)}px`,
      height: `${Math.max(0, rect.height)}px`,
      display: rect.width > 0 && rect.height > 0 ? "block" : "none",
    });
    return rect;
  };
  position();
  return { root, shadow, mapContainer, position };
}
