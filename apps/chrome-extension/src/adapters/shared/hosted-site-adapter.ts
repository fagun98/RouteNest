import type {
  AdapterInspection,
  AdapterPageKind,
  IntegrationMode,
  MapDetectionResult,
  MapLibrary,
  MapViewport,
  MountedOverlay,
  OverlayMountContext,
  SiteMapAdapter,
  SupportedSiteId,
  Unsubscribe,
} from "../contracts/site-map-adapter";
import { findLargestVisibleMap } from "./container-tracker";
import { detectIframeStatus } from "./iframe-detector";
import { detectMapLibrary } from "./map-library-detector";
import { TransparentMapLibreOverlay } from "./transparent-maplibre-overlay";
import { SafeViewportBridge } from "./viewport-bridge";
import { readFixtureViewport } from "./viewport-math";

export type HostedSiteAdapterConfig = {
  id: SupportedSiteId;
  displayName: string;
  supportedHosts: readonly string[];
  mapSelectors: readonly string[];
  expectedLibrary: MapLibrary;
  liveIntegrationMode: IntegrationMode;
  liveViewportSource: string;
  parseLiveViewport(url: URL): MapViewport | null;
  classifyPage?(url: URL): AdapterPageKind;
};

export function isLocalAdapterFixture(id: SupportedSiteId, url: URL): boolean {
  return (
    (url.hostname === "127.0.0.1" || url.hostname === "localhost") &&
    url.pathname.startsWith(`/adapters/${id}`)
  );
}

export class HostedSiteAdapter implements SiteMapAdapter {
  readonly id;
  readonly displayName;
  readonly supportedHosts;
  private bridge: SafeViewportBridge | null = null;
  private overlay: MountedOverlay | null = null;
  private lastDetection: MapDetectionResult | null = null;

  constructor(private readonly config: HostedSiteAdapterConfig) {
    this.id = config.id;
    this.displayName = config.displayName;
    this.supportedHosts = config.supportedHosts;
  }

  matches(url: URL): boolean {
    return (
      isLocalAdapterFixture(this.config.id, url) ||
      this.supportedHosts.includes(url.hostname)
    );
  }

  private fixture(url = new URL(location.href)): boolean {
    return isLocalAdapterFixture(this.config.id, url);
  }

  private pageKind(url: URL): AdapterPageKind {
    return this.fixture(url)
      ? "map"
      : (this.config.classifyPage?.(url) ?? "map");
  }

  async detectMap(): Promise<MapDetectionResult> {
    const result = findLargestVisibleMap([
      "[data-routenest-adapter-map]",
      ...this.config.mapSelectors,
    ]);
    this.lastDetection = {
      container: result.container,
      mapFound: Boolean(result.container),
      iframeStatus: detectIframeStatus(result.container),
      candidateCount: result.candidateCount,
      warnings: result.warnings,
    };
    return this.lastDetection;
  }

  async inspectPage(): Promise<AdapterInspection> {
    const url = new URL(location.href);
    const pageKind = this.pageKind(url);
    const detection = await this.detectMap();
    const supportedPage = pageKind === "map";
    const observedLibrary = detectMapLibrary(detection.container);
    const warnings = [...detection.warnings];
    if (detection.container && observedLibrary === "unknown") {
      warnings.push(
        `The map container was found, but ${this.displayName}'s map library was not identified.`,
      );
    } else if (
      detection.container &&
      observedLibrary !== "unknown" &&
      observedLibrary !== this.config.expectedLibrary
    ) {
      warnings.push(
        `Expected ${this.config.expectedLibrary}; observed ${observedLibrary}.`,
      );
    }
    if (!supportedPage) {
      warnings.push("RouteNest is disabled on this page type.");
    } else if (!detection.mapFound) {
      warnings.push("RouteNest could not find a visible map container.");
    }

    const integrationMode: IntegrationMode = !supportedPage
      ? "unsupported"
      : this.fixture(url)
        ? "synchronized-transparent-overlay"
        : this.config.liveIntegrationMode;

    return {
      siteId: this.id,
      supportedPage,
      pageKind,
      mapFound: detection.mapFound,
      mapContainerFound: detection.mapFound,
      mapLibrary:
        observedLibrary === "unknown"
          ? this.config.expectedLibrary
          : observedLibrary,
      integrationMode,
      viewportSource: this.fixture(url)
        ? "sanitized-fixture-events"
        : this.config.liveViewportSource,
      iframeStatus: detection.iframeStatus,
      warnings,
    };
  }

  async mountOverlay(context: OverlayMountContext): Promise<MountedOverlay> {
    this.overlay?.destroy();
    this.overlay = new TransparentMapLibreOverlay(context);
    return this.overlay;
  }

  async getViewport(): Promise<MapViewport | null> {
    const url = new URL(location.href);
    const container =
      this.lastDetection?.container ?? (await this.detectMap()).container;
    return this.fixture(url)
      ? readFixtureViewport(container)
      : this.config.parseLiveViewport(url);
  }

  async subscribeViewport(
    callback: (viewport: MapViewport) => void,
  ): Promise<Unsubscribe> {
    this.bridge?.destroy();
    const url = new URL(location.href);
    const container =
      this.lastDetection?.container ?? (await this.detectMap()).container;
    this.bridge = new SafeViewportBridge(
      () =>
        this.fixture(new URL(location.href))
          ? readFixtureViewport(container)
          : this.config.parseLiveViewport(new URL(location.href)),
      this.fixture(url) ? container : null,
    );
    return this.bridge.subscribe(callback);
  }

  async refreshDetection(): Promise<void> {
    await this.detectMap();
  }

  async destroy(): Promise<void> {
    this.bridge?.destroy();
    this.bridge = null;
    this.overlay?.destroy();
    this.overlay = null;
    this.lastDetection = null;
  }
}
