/** The few line icons the components draw. They take the text color and hide from screen readers. */

export function ChevronIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" data-icon>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function CheckIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" data-icon>
      <path d="M20 6 9 17l-5-5" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" data-icon>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}
