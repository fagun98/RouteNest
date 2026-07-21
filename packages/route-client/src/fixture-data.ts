import type {
  RouteMapResponse,
  RouteSearchResult,
  SyncStatus,
} from "@routenest/contracts";

const retrievedAt = "2026-07-15T12:00:00.000Z";

export const fixtureSearchResults: RouteSearchResult[] = [
  {
    id: "00000000-0000-4000-8000-000000000356",
    tflLineId: "356",
    routeNumber: "356",
    displayName: "356",
    isNightRoute: false,
    variantCount: 2,
    directions: ["inbound", "outbound"],
    endpoints: [
      {
        direction: "inbound",
        origin: "Shirley",
        destination: "Upper Sydenham",
      },
      {
        direction: "outbound",
        origin: "Upper Sydenham",
        destination: "Shirley",
      },
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000024",
    tflLineId: "24",
    routeNumber: "24",
    displayName: "24",
    isNightRoute: false,
    variantCount: 2,
    directions: ["inbound", "outbound"],
    endpoints: [
      {
        direction: "inbound",
        origin: "Hampstead Heath",
        destination: "Pimlico",
      },
      {
        direction: "outbound",
        origin: "Pimlico",
        destination: "Hampstead Heath",
      },
    ],
  },
  {
    id: "00000000-0000-4000-8000-000000000068",
    tflLineId: "N68",
    routeNumber: "N68",
    displayName: "N68",
    isNightRoute: true,
    variantCount: 1,
    directions: ["inbound"],
    endpoints: [
      {
        direction: "inbound",
        origin: "Old Coulsdon",
        destination: "Tottenham Court Road",
      },
    ],
  },
];

export const fixtureRoutes: RouteMapResponse[] = [
  {
    route: {
      id: fixtureSearchResults[0].id,
      tflLineId: "356",
      routeNumber: "356",
      displayName: "356",
      isNightRoute: false,
      retrievedAt,
    },
    variants: [
      {
        id: "10000000-0000-4000-8100-000000000356",
        direction: "inbound",
        origin: "Shirley",
        destination: "Upper Sydenham",
        serviceType: "regular",
        geometrySource: "tfl",
        geometry: {
          type: "LineString",
          coordinates: [
            [-0.049, 51.374],
            [-0.038, 51.393],
            [-0.025, 51.411],
            [-0.061, 51.431],
          ],
        },
        stops: [
          {
            id: "20000000-0000-4000-8100-000000000001",
            tflStopId: "490000001A",
            name: "Shirley Library",
            stopLetter: "A",
            towards: "Elmers End",
            sequence: 0,
            latitude: 51.374,
            longitude: -0.049,
          },
          {
            id: "20000000-0000-4000-8100-000000000002",
            tflStopId: "490000002B",
            name: "Elmers End Station",
            stopLetter: "B",
            towards: "Penge",
            sequence: 1,
            latitude: 51.393,
            longitude: -0.038,
          },
          {
            id: "20000000-0000-4000-8100-000000000003",
            tflStopId: "490000003C",
            name: "Penge East",
            stopLetter: "C",
            towards: "Upper Sydenham",
            sequence: 2,
            latitude: 51.411,
            longitude: -0.025,
          },
        ],
      },
      {
        id: "10000000-0000-4000-8200-000000000356",
        direction: "outbound",
        origin: "Upper Sydenham",
        destination: "Shirley",
        serviceType: "regular",
        geometrySource: "constructed_from_stop_sequence",
        geometry: {
          type: "LineString",
          coordinates: [
            [-0.061, 51.431],
            [-0.025, 51.411],
            [-0.038, 51.393],
            [-0.049, 51.374],
          ],
        },
        stops: [
          {
            id: "20000000-0000-4000-8200-000000000001",
            tflStopId: "490000004D",
            name: "Upper Sydenham",
            stopLetter: "D",
            towards: "Penge",
            sequence: 0,
            latitude: 51.431,
            longitude: -0.061,
          },
          {
            id: "20000000-0000-4000-8200-000000000002",
            tflStopId: "490000005E",
            name: "Penge East",
            stopLetter: "E",
            towards: "Shirley",
            sequence: 1,
            latitude: 51.411,
            longitude: -0.025,
          },
        ],
      },
    ],
  },
  {
    route: {
      id: fixtureSearchResults[1].id,
      tflLineId: "24",
      routeNumber: "24",
      displayName: "24",
      isNightRoute: false,
      retrievedAt,
    },
    variants: [
      {
        id: "10000000-0000-4000-8100-000000000024",
        direction: "inbound",
        origin: "Hampstead Heath",
        destination: "Pimlico",
        serviceType: "regular",
        geometrySource: "tfl",
        geometry: {
          type: "LineString",
          coordinates: [
            [-0.17, 51.555],
            [-0.142, 51.539],
            [-0.129, 51.515],
            [-0.132, 51.489],
          ],
        },
        stops: [
          {
            id: "30000000-0000-4000-8100-000000000001",
            tflStopId: "490000024A",
            name: "Hampstead Heath",
            stopLetter: "A",
            towards: "Camden Town",
            sequence: 0,
            latitude: 51.555,
            longitude: -0.17,
          },
          {
            id: "30000000-0000-4000-8100-000000000002",
            tflStopId: "490000024B",
            name: "Camden Town Station",
            stopLetter: "B",
            towards: "Westminster",
            sequence: 1,
            latitude: 51.539,
            longitude: -0.142,
          },
          {
            id: "30000000-0000-4000-8100-000000000003",
            tflStopId: "490000024C",
            name: "Westminster Station",
            stopLetter: "C",
            towards: "Pimlico",
            sequence: 2,
            latitude: 51.515,
            longitude: -0.129,
          },
        ],
      },
      {
        id: "10000000-0000-4000-8200-000000000024",
        direction: "outbound",
        origin: "Pimlico",
        destination: "Hampstead Heath",
        serviceType: "regular",
        geometrySource: "tfl",
        geometry: {
          type: "LineString",
          coordinates: [
            [-0.132, 51.489],
            [-0.129, 51.515],
            [-0.142, 51.539],
            [-0.17, 51.555],
          ],
        },
        stops: [
          {
            id: "30000000-0000-4000-8200-000000000001",
            tflStopId: "490000024D",
            name: "Pimlico Station",
            stopLetter: "D",
            towards: "Westminster",
            sequence: 0,
            latitude: 51.489,
            longitude: -0.132,
          },
          {
            id: "30000000-0000-4000-8200-000000000002",
            tflStopId: "490000024E",
            name: "Camden Town Station",
            stopLetter: "E",
            towards: "Hampstead Heath",
            sequence: 1,
            latitude: 51.539,
            longitude: -0.142,
          },
        ],
      },
    ],
  },
];

export const fixtureSyncStatus: SyncStatus = {
  lastSuccessfulSync: retrievedAt,
  activeRouteCount: 2,
  activeVariantCount: 4,
  stopCount: 10,
  dataAgeSeconds: 0,
  geometrySources: { tfl: 3, constructed_from_stop_sequence: 1 },
  routesMissingTflGeometry: 1,
};
