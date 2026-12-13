export function DualMotionLogo({
  className = 'w-7 h-7',
}: {
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 36 32"
      aria-hidden="true"
      fill="none"
    >
      <path fill="#ff602b" d="M1 25 11 5h9L10 25z" />
      <path fill="currentColor" d="M14 27 25 5h3a7 7 0 0 1 6.2 10.2L28.3 27z" />
      <path fill="#ff602b" d="M14 27 25 5h5L19 27z" />
    </svg>
  );
}
