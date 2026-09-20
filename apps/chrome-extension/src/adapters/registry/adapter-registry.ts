import type {
  SiteMapAdapter,
  SupportedSiteId,
} from "../contracts/site-map-adapter";
import { OpenRailwayMapAdapter } from "../openrailwaymap/openrailwaymap-adapter";
import { OpenStreetBrowserAdapter } from "../openstreetbrowser/openstreetbrowser-adapter";
import { OpenStreetMapAdapter } from "../openstreetmap/openstreetmap-adapter";
import { OsmappAdapter } from "../osmapp/osmapp-adapter";
import { adapterBuildEnabled } from "../shared/permission-gate";
import { WheelmapAdapter } from "../wheelmap/wheelmap-adapter";
import { matchSupportedHost } from "./host-matcher";

type AdapterFactory = () => SiteMapAdapter;

const factories: Record<SupportedSiteId, AdapterFactory> = {
  osmapp: () => new OsmappAdapter(),
  wheelmap: () => new WheelmapAdapter(),
  openstreetbrowser: () => new OpenStreetBrowserAdapter(),
  openstreetmap: () => new OpenStreetMapAdapter(),
  openrailwaymap: () => new OpenRailwayMapAdapter(),
};

export class AdapterRegistry {
  private active: SiteMapAdapter | null = null;

  async select(url: URL): Promise<SiteMapAdapter | null> {
    const siteId = matchSupportedHost(url);
    if (!siteId || !adapterBuildEnabled(siteId)) {
      await this.destroy();
      return null;
    }
    if (this.active?.id === siteId && this.active.matches(url)) {
      return this.active;
    }
    await this.destroy();
    this.active = factories[siteId]();
    return this.active.matches(url) ? this.active : null;
  }

  current(): SiteMapAdapter | null {
    return this.active;
  }

  diagnostics() {
    return { activeSiteId: this.active?.id ?? null };
  }

  async destroy(): Promise<void> {
    await this.active?.destroy();
    this.active = null;
  }
}
