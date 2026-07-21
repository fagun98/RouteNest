export const RIGHTMOVE_MAP_SIGNATURES = [
  '[data-testid="map"]',
  '[role="region"][aria-label="Map"]',
] as const;

export const RIGHTMOVE_MAP_PATH = /^\/property-to-rent\/map\.html$/;
export const RIGHTMOVE_SEARCH_PATH =
  /^\/property-to-rent\/(find|search)\.html$/;
export const RIGHTMOVE_PROPERTY_PATH = /^\/properties\/\d+/;

export function findRightmoveMap(): HTMLElement | null {
  for (const selector of RIGHTMOVE_MAP_SIGNATURES) {
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      const rect = element.getBoundingClientRect();
      if (rect.width >= 240 && rect.height >= 240) return element;
    }
  }
  return null;
}
