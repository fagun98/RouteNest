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
  timestamp: number;
};

export type Unsubscribe = () => void;

export interface ViewportBridge {
  getCurrent(): Promise<MapViewport | null>;
  subscribe(callback: (viewport: MapViewport) => void): Promise<Unsubscribe>;
  destroy(): void;
}
