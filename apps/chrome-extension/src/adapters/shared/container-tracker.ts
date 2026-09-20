export type TrackedMapContainer = {
  container: HTMLElement | null;
  candidateCount: number;
  warnings: string[];
};

function visibleArea(element: HTMLElement): number {
  const rect = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  if (
    rect.width < 240 ||
    rect.height < 240 ||
    style.display === "none" ||
    style.visibility === "hidden" ||
    Number(style.opacity) === 0
  ) {
    return 0;
  }
  return rect.width * rect.height;
}

export function findLargestVisibleMap(
  selectors: readonly string[],
): TrackedMapContainer {
  const candidates = new Map<HTMLElement, number>();
  for (const selector of selectors) {
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      const area = visibleArea(element);
      if (area > 0) candidates.set(element, area);
    }
  }
  const ordered = [...candidates.entries()].sort((a, b) => b[1] - a[1]);
  const warnings: string[] = [];
  if (ordered.length > 1) {
    warnings.push(
      `RouteNest found ${ordered.length} visible map candidates and selected the largest.`,
    );
  }
  if (
    ordered.length > 1 &&
    Math.abs(ordered[0][1] - ordered[1][1]) < ordered[0][1] * 0.05
  ) {
    warnings.push("Multiple map candidates have similar dimensions.");
  }
  return {
    container: ordered[0]?.[0] ?? null,
    candidateCount: ordered.length,
    warnings,
  };
}
