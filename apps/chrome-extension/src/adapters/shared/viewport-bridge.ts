import type {
  MapViewport,
  Unsubscribe,
  ViewportBridge,
} from "../contracts/site-map-adapter";
import { CleanupManager } from "./cleanup-manager";
import { subscribeSafeNavigation } from "./spa-navigation";

export class SafeViewportBridge implements ViewportBridge {
  private cleanup = new CleanupManager();

  constructor(
    private readonly read: () => MapViewport | null,
    private readonly fixtureContainer: HTMLElement | null,
  ) {}

  async getCurrent(): Promise<MapViewport | null> {
    return this.read();
  }

  async subscribe(
    callback: (viewport: MapViewport) => void,
  ): Promise<Unsubscribe> {
    let frame: number | null = null;
    const publish = () => {
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        const viewport = this.read();
        if (viewport) callback({ ...viewport, timestamp: Date.now() });
      });
    };
    this.cleanup.add(subscribeSafeNavigation(publish));
    window.addEventListener("resize", publish);
    document.addEventListener("visibilitychange", publish);
    this.cleanup.add(() => window.removeEventListener("resize", publish));
    this.cleanup.add(() =>
      document.removeEventListener("visibilitychange", publish),
    );
    if (this.fixtureContainer) {
      const observer = new MutationObserver(publish);
      observer.observe(this.fixtureContainer, {
        attributes: true,
        attributeFilter: [
          "data-center-longitude",
          "data-center-latitude",
          "data-zoom",
          "data-bearing",
          "data-pitch",
        ],
      });
      this.fixtureContainer.addEventListener(
        "routenest:fixture-viewport",
        publish,
      );
      this.cleanup.add(() => observer.disconnect());
      this.cleanup.add(() =>
        this.fixtureContainer?.removeEventListener(
          "routenest:fixture-viewport",
          publish,
        ),
      );
    }
    this.cleanup.add(() => {
      if (frame !== null) window.cancelAnimationFrame(frame);
    });
    return () => this.destroy();
  }

  destroy(): void {
    this.cleanup.destroy();
  }
}
