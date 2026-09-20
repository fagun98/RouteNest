export class CleanupManager {
  private callbacks = new Set<() => void>();
  private destroyed = false;

  add(callback: () => void): () => void {
    if (this.destroyed) {
      callback();
      return () => undefined;
    }
    this.callbacks.add(callback);
    return () => this.callbacks.delete(callback);
  }

  get size(): number {
    return this.callbacks.size;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const callback of [...this.callbacks].reverse()) callback();
    this.callbacks.clear();
  }
}
