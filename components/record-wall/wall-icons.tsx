type IconProps = {
  className?: string;
};

function base(className = "size-4") {
  return {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
}

export function FullscreenIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M8 3H3v5M16 3h5v5M8 21H3v-5M21 16v5h-5" />
    </svg>
  );
}

export function ExitFullscreenIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5" />
    </svg>
  );
}

export function SlidersIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M4 6h5M15 6h5M4 12h9M19 12h1M4 18h2M11 18h9" />
      <circle cx="12" cy="6" r="2" />
      <circle cx="17" cy="12" r="2" />
      <circle cx="8" cy="18" r="2" />
    </svg>
  );
}

export function FrameIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <rect x="3" y="3" width="18" height="18" rx="1.5" />
      <rect x="7" y="7" width="10" height="10" rx="1" />
    </svg>
  );
}

export function HelpIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 1 1 3.8 2.2c-.8.5-1.3 1-1.3 1.8v.3" />
      <path d="M12 17h.01" />
    </svg>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function PinIcon({
  className,
  filled = false,
}: IconProps & { filled?: boolean }) {
  return (
    <svg {...base(className)} fill={filled ? "currentColor" : "none"}>
      <path d="M9 3h6l-.8 5.2 3.3 3.3H6.5l3.3-3.3L9 3Z" />
      <path d="M12 11.5V21" />
    </svg>
  );
}

export function FlipIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="M4 8a8 8 0 0 1 14-3M20 16a8 8 0 0 1-14 3" />
      <path d="M4 3v5h5M20 21v-5h-5" />
    </svg>
  );
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <svg {...base(className)}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
