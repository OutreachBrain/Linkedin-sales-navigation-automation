const DEFAULT_TIMEOUT_MS = 4500;

/** Resolves true when the observed subtree mutates before timeout. */
export function waitForDomChange(
  root: ParentNode,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (changed: boolean) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      clearTimeout(timer);
      resolve(changed);
    };

    const observer = new MutationObserver(() => finish(true));
    observer.observe(root, { childList: true, subtree: true, attributes: true });
    const timer = setTimeout(() => finish(false), timeoutMs);
  });
}
