export function subscribeSafeNavigation(callback: () => void): () => void {
  const events = ["popstate", "hashchange", "routenest:navigation"] as const;
  for (const event of events) window.addEventListener(event, callback);
  return () => {
    for (const event of events) window.removeEventListener(event, callback);
  };
}
