export type GeoBounds = {
  west: number;
  south: number;
  east: number;
  north: number;
};

export type MapViewport = {
  center: [longitude: number, latitude: number];
  zoom: number;
  bearing: number;
  pitch: number;
  bounds?: GeoBounds;
  /** Ground resolution at the viewport centre. Used to normalize different engines. */
  metersPerPixel?: number;
  width?: number;
  height?: number;
  sequence?: number;
  sourceQuality?: "host-projection" | "url" | "fixture";
  timestamp: number;
};

export type ProjectedPoint = [x: number, y: number];

export type Unsubscribe = () => void;

export interface ViewportBridge {
  getCurrent(): Promise<MapViewport | null>;
  subscribe(callback: (viewport: MapViewport) => void): Promise<Unsubscribe>;
  project?(
    positions: Array<[number, number]>,
  ): Promise<ProjectedPoint[] | null>;
  destroy(): void;
}
