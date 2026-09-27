export type AdapterPageKind =
  "map" | "search-results" | "property-detail" | "edit" | "unsupported";

export type MapLibrary =
  | "maplibre"
  | "mapbox-gl"
  | "leaflet"
  | "google-maps"
  | "openlayers"
  | "unknown";

export type IntegrationMode =
  | "native-host-layer"
  | "synchronized-transparent-overlay"
  | "url-synchronized-overlay"
  | "manual-synchronized-overlay"
  | "companion-map"
  | "unsupported";

export type IframeStatus = "none" | "same-origin" | "cross-origin" | "unknown";

export type AdapterInspection = {
  siteId: string;
  supportedPage: boolean;
  pageKind: AdapterPageKind;
  mapFound: boolean;
  mapContainerFound: boolean;
  mapLibrary: MapLibrary;
  integrationMode: IntegrationMode;
  viewportSource: string;
  iframeStatus: IframeStatus;
  warnings: string[];
  capabilities?: {
    instanceAccessible: boolean;
    viewportReadable: boolean;
    projectionUsable: boolean;
  };
};

export type MapDetectionResult = {
  container: HTMLElement | null;
  mapFound: boolean;
  iframeStatus: IframeStatus;
  candidateCount: number;
  warnings: string[];
};
