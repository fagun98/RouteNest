export function observeMapDom(target: Node, callback: () => void): () => void {
  let frame: number | null = null;
  const schedule = () => {
    if (frame !== null) return;
    frame = window.requestAnimationFrame(() => {
      frame = null;
      callback();
    });
  };
  const observer = new MutationObserver(schedule);
  observer.observe(target, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    if (frame !== null) window.cancelAnimationFrame(frame);
  };
}
