import type { OverlayRouteState } from "@extension/adapters/site-adapter";
import { RightmoveAdapter } from "@extension/adapters/rightmove/rightmove-adapter";
import { findRightmoveMap } from "@extension/adapters/rightmove/signatures";
import {
  SandboxAdapter,
  SANDBOX_MAP_SELECTOR,
} from "@extension/adapters/sandbox/sandbox-adapter";
import type {
  AdapterDetectionResult,
  OverlayHandle,
  SiteMapAdapter,
} from "@extension/adapters/site-adapter";
import { createMessage, parseMessage } from "@extension/messaging/protocol";

declare global {
  interface Window {
    __routeNestContentController?: ContentController;
  }
}

const emptyState: OverlayRouteState = {
  routes: [],
  selected: [],
  showStops: true,
};

class ContentController {
  private adapter: SiteMapAdapter | null = null;
  private overlay: OverlayHandle | null = null;
  private mountedContainer: HTMLElement | null = null;
  private routeState: OverlayRouteState = emptyState;
  private observer: MutationObserver | null = null;
  private viewportUnsubscribe: (() => void) | null = null;
  private messageListener: (
    message: unknown,
    sender: ChromeMessageSender,
    sendResponse: (response?: unknown) => void,
  ) => boolean | void;
  private scheduled = false;
  private destroyed = false;
  private observedUrl = location.href;

  constructor() {
    this.messageListener = (value, _sender, sendResponse) => {
      try {
        const message = parseMessage(value);
        if (message.type === "ROUTE_DATA_UPDATED") {
          this.routeState = {
            routes: message.payload.routes,
            selected: message.payload.state.routes,
            showStops: message.payload.state.showStops,
          };
          this.overlay?.updateState(this.routeState);
          void this.detectAndMount();
          sendResponse(createMessage("PONG", {}));
          return false;
        }
        if (message.type === "FIT_SELECTED_ROUTES") {
          this.overlay?.fitSelectedRoutes();
          sendResponse(createMessage("PONG", {}));
          return false;
        }
        if (message.type === "OVERLAY_UNMOUNT") {
          void this.unmount(message.payload.reason);
          sendResponse(createMessage("PONG", {}));
          return false;
        }
        if (message.type === "PING") {
          sendResponse(createMessage("PONG", {}));
          return false;
        }
      } catch {
        sendResponse(
          createMessage("ADAPTER_ERROR", {
            code: "INVALID_MESSAGE",
            message: "RouteNest rejected an invalid extension message.",
          }),
        );
      }
      return false;
    };
  }

  async start() {
    chrome.runtime.onMessage.addListener(this.messageListener);
    window.addEventListener("pagehide", this.onPageHide, { once: true });
    window.addEventListener("popstate", this.scheduleDetection);
    window.addEventListener("hashchange", this.scheduleDetection);
    window.addEventListener("routenest:navigation", this.scheduleDetection);
    this.installObserver();
    await this.detectAndMount();
    try {
      const response = parseMessage(
        await chrome.runtime.sendMessage(createMessage("PING", {})),
      );
      if (response.type !== "ROUTE_DATA_UPDATED") return;
      this.routeState = {
        routes: response.payload.routes,
        selected: response.payload.state.routes,
        showStops: response.payload.state.showStops,
      };
      this.overlay?.updateState(this.routeState);
    } catch {
      await this.reportError(
        "BACKGROUND_UNAVAILABLE",
        "RouteNest could not connect to the extension background.",
      );
    }
  }

  private installObserver() {
    this.observer?.disconnect();
    const target =
      document.querySelector<HTMLElement>("[data-routenest-simulator]") ??
      document.querySelector<HTMLElement>("main") ??
      document.body;
    if (!target) return;
    this.observer = new MutationObserver(this.scheduleDetection);
    this.observer.observe(target, { childList: true, subtree: true });
  }

  private readonly scheduleDetection = () => {
    if (this.scheduled || this.destroyed) return;
    this.scheduled = true;
    window.requestAnimationFrame(() => {
      this.scheduled = false;
      void this.detectAndMount();
    });
  };

  private selectAdapter(): SiteMapAdapter | null {
    const url = new URL(location.href);
    if (__ROUTENEST_FLAGS__.enableSandboxAdapter) {
      const sandbox = new SandboxAdapter();
      if (sandbox.matches(url)) return sandbox;
    }
    if (__ROUTENEST_FLAGS__.enableRightmoveAdapter) {
      const rightmove = new RightmoveAdapter();
      if (rightmove.matches(url)) return rightmove;
    }
    return null;
  }

  private currentContainer(): HTMLElement | null {
    if (this.adapter?.siteId === "sandbox") {
      return document.querySelector<HTMLElement>(SANDBOX_MAP_SELECTOR);
    }
    if (this.adapter?.siteId === "rightmove") return findRightmoveMap();
    return null;
  }

  private async detectAndMount() {
    if (this.destroyed) return;
    const navigated = this.observedUrl !== location.href;
    if (navigated) {
      this.observedUrl = location.href;
      await this.unmount("navigation");
      this.installObserver();
    }
    const candidate = this.selectAdapter();
    if (!candidate) {
      await this.unmount("unsupported-page");
      await this.reportStatus({
        supported: false,
        pageKind: "unsupported",
        mapFound: false,
        integrationMode: "unsupported",
        warnings: ["Unsupported page"],
      });
      return;
    }
    if (this.adapter?.siteId !== candidate.siteId) {
      await this.unmount("adapter-change");
      this.adapter = candidate;
    }
    const detection = await this.adapter.detect();
    const container = this.currentContainer();
    if (
      this.overlay &&
      (!container ||
        !this.mountedContainer?.isConnected ||
        container !== this.mountedContainer)
    ) {
      await this.unmount("map-container-replaced");
      this.adapter = candidate;
    }
    if (
      !this.overlay &&
      detection.mapFound &&
      detection.integrationMode === "synchronized-overlay" &&
      container
    ) {
      const viewport = await this.adapter.getViewport();
      if (viewport) {
        this.overlay = await this.adapter.mount({
          container,
          viewport,
          state: this.routeState,
        });
        this.mountedContainer = container;
        this.viewportUnsubscribe = await this.adapter.subscribeViewport(
          (nextViewport) => this.overlay?.updateViewport(nextViewport),
        );
      }
    }
    await this.reportStatus(detection);
  }

  private async reportStatus(detection: AdapterDetectionResult) {
    const diagnostics = this.overlay?.diagnostics();
    try {
      await chrome.runtime.sendMessage(
        createMessage(
          "ADAPTER_STATUS",
          {
            siteId: this.adapter?.siteId ?? null,
            pageKind: detection.pageKind,
            supported: detection.supported,
            mapFound: detection.mapFound,
            integrationMode: detection.integrationMode ?? "unsupported",
            permissionGranted: true,
            adapterEnabled: Boolean(this.adapter),
            warnings: detection.warnings,
            ...(diagnostics
              ? {
                  diagnostics: {
                    ...diagnostics,
                    viewportSource:
                      this.adapter?.siteId === "sandbox"
                        ? "sandbox-events"
                        : "unavailable",
                  },
                }
              : {}),
          },
          { siteId: this.adapter?.siteId },
        ),
      );
    } catch {
      // Service workers can stop between status updates; the next PING recovers.
    }
  }

  private async reportError(code: string, message: string) {
    try {
      await chrome.runtime.sendMessage(
        createMessage("ADAPTER_ERROR", { code, message }),
      );
    } catch {
      // Nothing else in the page should be affected by an extension failure.
    }
  }

  private async unmount(reason: string) {
    void reason;
    this.viewportUnsubscribe?.();
    this.viewportUnsubscribe = null;
    this.overlay?.destroy();
    this.overlay = null;
    this.mountedContainer = null;
    await this.adapter?.destroy();
  }

  private readonly onPageHide = () => {
    void this.destroy();
  };

  async destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.observer?.disconnect();
    this.observer = null;
    chrome.runtime.onMessage.removeListener(this.messageListener);
    window.removeEventListener("popstate", this.scheduleDetection);
    window.removeEventListener("hashchange", this.scheduleDetection);
    window.removeEventListener("routenest:navigation", this.scheduleDetection);
    await this.unmount("destroy");
    window.__routeNestContentController = undefined;
  }
}

if (!window.__routeNestContentController) {
  window.__routeNestContentController = new ContentController();
  void window.__routeNestContentController.start();
}
