export type ClickMethod =
  | 'pointer-mouse-sequence'
  | 'native-click'
  | 'pointer-mouse-sequence+native-click';

export interface UserLikeClickResult {
  method: ClickMethod;
  scrolledIntoView: boolean;
}

function dispatchMouse(el: Element, type: string): void {
  el.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      view: el.ownerDocument.defaultView ?? undefined,
    }),
  );
}

function dispatchPointer(el: Element, type: string): void {
  if (typeof PointerEvent === 'undefined') return;
  el.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      pointerType: 'mouse',
      isPrimary: true,
    }),
  );
}

/** scrollIntoView + pointer/mouse sequence; optional native .click(). */
export function simulateUserLikeClick(
  el: HTMLElement,
  opts: { alsoNativeClick?: boolean } = { alsoNativeClick: true },
): UserLikeClickResult {
  let scrolledIntoView = false;
  try {
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    scrolledIntoView = true;
  } catch {
    try {
      el.scrollIntoView();
      scrolledIntoView = true;
    } catch {
      scrolledIntoView = false;
    }
  }

  el.focus();

  dispatchPointer(el, 'pointerdown');
  dispatchMouse(el, 'mousedown');
  dispatchPointer(el, 'pointerup');
  dispatchMouse(el, 'mouseup');
  dispatchMouse(el, 'click');

  if (opts.alsoNativeClick !== false) {
    el.click();
    return {
      method: 'pointer-mouse-sequence+native-click',
      scrolledIntoView,
    };
  }

  return { method: 'pointer-mouse-sequence', scrolledIntoView };
}
