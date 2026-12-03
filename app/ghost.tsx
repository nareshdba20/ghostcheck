// GhostCheck's ghost. Friendly on purpose: it points at moments worth a listen, it never accuses anyone.
// Decorative only, so it is hidden from screen readers; the text next to it always says what it means.

export function Ghost({ size = 48, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      className={`ghost ${className}`}
      width={size}
      height={size * 1.125}
      viewBox="0 0 64 72"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M32 4C17.6 4 8 15.2 8 29.5V66l6.5-5.5L21 66l5.5-5.5L32 66l5.5-5.5L43 66l6.5-5.5L56 66V29.5C56 15.2 46.4 4 32 4z"
        fill="currentColor"
      />
      <ellipse cx="24" cy="30" rx="4" ry="5.2" fill="#1a1633" />
      <ellipse cx="40" cy="30" rx="4" ry="5.2" fill="#1a1633" />
      <circle cx="25.4" cy="28.2" r="1.3" fill="#fff" />
      <circle cx="41.4" cy="28.2" r="1.3" fill="#fff" />
      <ellipse cx="32" cy="42" rx="3.4" ry="4" fill="#1a1633" />
      <ellipse cx="17" cy="38" rx="3.2" ry="2" fill="#ffb3c7" opacity="0.55" />
      <ellipse cx="47" cy="38" rx="3.2" ry="2" fill="#ffb3c7" opacity="0.55" />
    </svg>
  );
}
