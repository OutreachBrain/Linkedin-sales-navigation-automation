/** Reusable Tailwind class groups aligned with OutreachBrain tokens. */
export const ob = {
  page: 'min-h-full bg-ob-bg text-sm text-ob-text',
  card: 'rounded-ob-card border border-ob-border bg-ob-card shadow-ob-soft',
  cardPad: 'rounded-ob-card border border-ob-border bg-ob-card p-4 shadow-ob-soft',
  cardInner: 'rounded-ob-control border border-ob-border-subtle bg-ob-bg/60 p-3',
  sectionTitle:
    'mb-2 text-[11px] font-semibold uppercase tracking-wide text-ob-text',
  heading: 'font-semibold text-ob-text',
  subheading: 'text-xs text-ob-text',
  muted: 'text-ob-text',
  label: 'text-xs text-ob-text',
  input:
    'mt-1 w-full rounded-ob-control border border-ob-border bg-ob-card px-3 py-2 text-ob-text placeholder:text-ob-text-placeholder focus:border-ob-primary focus:outline-none focus:ring-2 focus:ring-ob-primary/15',
  textarea:
    'mt-1 w-full rounded-ob-control border border-ob-border bg-ob-card px-3 py-2 text-ob-text placeholder:text-ob-text-placeholder focus:border-ob-primary focus:outline-none focus:ring-2 focus:ring-ob-primary/15',
  btnPrimary:
    'rounded-ob-control bg-ob-primary px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-ob-primary-hover disabled:cursor-not-allowed disabled:opacity-40',
  btnPrimaryFull: 'w-full rounded-ob-control bg-ob-primary py-2.5 text-sm font-medium text-white transition-colors hover:bg-ob-primary-hover disabled:opacity-40',
  btnSecondary:
    'rounded-ob-control border border-ob-border bg-ob-card px-3 py-2 text-sm text-ob-text transition-colors hover:bg-ob-bg disabled:opacity-40',
  btnSecondarySm:
    'rounded-ob-control border border-ob-border bg-ob-card px-2 py-1 text-[11px] text-ob-text hover:bg-ob-bg',
  btnSoft:
    'rounded-ob-control bg-ob-primary-soft px-2 py-1 text-[11px] font-medium text-ob-primary hover:bg-ob-primary-soft-border/40',
  btnGhost: 'text-xs text-ob-text underline opacity-80 hover:opacity-100',
  divider: 'border-ob-border-subtle',
  alertError:
    'rounded-ob-control border border-ob-danger/25 bg-red-50 px-3 py-2 text-xs text-ob-danger',
  alertWarning:
    'rounded-ob-control border border-ob-warning/25 bg-amber-50 px-3 py-2 text-xs text-ob-warning',
  alertInfo:
    'rounded-ob-control border border-ob-primary-soft-border bg-ob-primary-soft px-3 py-2 text-xs text-ob-text',
  devPanel:
    'rounded-ob-card border border-dashed border-ob-border bg-ob-card/80 p-3',
  debugPre:
    'mt-2 max-h-48 overflow-auto rounded-ob-control border border-ob-border-subtle bg-ob-bg p-2 text-[10px] text-ob-text-placeholder whitespace-pre-wrap',
  listItem:
    'rounded-ob-control border border-ob-border bg-ob-card p-3 shadow-ob-soft',
  pill:
    'inline-flex items-center rounded-full border border-ob-border-subtle bg-ob-card px-2.5 py-0.5 text-[10px] font-medium text-ob-text',
  pillSuccess:
    'inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-medium text-ob-success',
  pillWarning:
    'inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-medium text-ob-warning',
  pillPrimary:
    'inline-flex items-center rounded-full bg-ob-primary-soft px-2.5 py-0.5 text-[10px] font-medium text-ob-primary',
  pillDanger:
    'inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-[10px] font-medium text-ob-danger',
  statValue: 'text-sm font-semibold tabular-nums text-ob-text',
  statValueAccent: 'text-sm font-semibold tabular-nums text-ob-primary',
  statValueSuccess: 'text-sm font-semibold tabular-nums text-ob-success',
  statRow:
    'flex items-center justify-between gap-3 rounded-ob-control border border-ob-border-subtle bg-ob-bg/80 px-2.5 py-2',
  statRowLabel: 'text-xs text-ob-text',
} as const;
