/** Text as shown in the card (prefers innerText for visible truncation/ellipsis). */
export function visibleText(el: Element | null | undefined): string {
  if (!el) return '';
  const html = el as HTMLElement;
  const raw = html.innerText ?? el.textContent ?? '';
  return raw.replace(/\s+/g, ' ').trim();
}
