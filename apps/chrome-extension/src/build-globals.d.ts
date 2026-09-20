declare const __ROUTENEST_BUILD_MODE__: "development" | "production";
declare const __ROUTENEST_FLAGS__: {
  enableSandboxAdapter: boolean;
  enableRightmoveAdapter: boolean;
  rightmovePermissionCleared: boolean;
  enableOsmappAdapter: boolean;
  enableWheelmapAdapter: boolean;
  enableOpenStreetBrowserAdapter: boolean;
  enableOpenStreetMapAdapter: boolean;
  enableOpenRailwayMapAdapter: boolean;
  osmappPublicReleaseCleared: boolean;
  wheelmapPublicReleaseCleared: boolean;
  openStreetBrowserPublicReleaseCleared: boolean;
  openStreetMapPublicReleaseCleared: boolean;
  openRailwayMapPublicReleaseCleared: boolean;
  storeReadyBuild: boolean;
};
declare const __ROUTENEST_ROUTE_CONFIG__: {
  dataSource: "fixture" | "supabase";
  supabaseUrl: string;
  supabasePublishableKey: string;
};

declare module "*.html?raw" {
  const contents: string;
  export default contents;
}
