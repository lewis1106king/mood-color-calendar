import type { SVGProps } from "react";
import type { EmotionId } from "../types";

type IconProps = SVGProps<SVGSVGElement>;

function base(props: IconProps): IconProps {
  return {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
    ...props,
  };
}

export function EmotionIcon({ id, ...props }: IconProps & { id: EmotionId }) {
  const svg = base(props);
  if (id === "joy") {
    return (
      <svg {...svg}>
        <circle cx="12" cy="12" r="3.2" />
        <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6.1 6.1l1.5 1.5M16.4 16.4l1.5 1.5M17.9 6.1l-1.5 1.5M7.6 16.4l-1.5 1.5" />
      </svg>
    );
  }
  if (id === "calm") {
    return (
      <svg {...svg}>
        <path d="M3 9c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" />
        <path d="M3 15c2 0 2-2 4-2s2 2 4 2 2-2 4-2 2 2 4 2" />
      </svg>
    );
  }
  if (id === "sad") {
    return (
      <svg {...svg}>
        <path d="M12 3.5c2.8 3.2 4.5 5.6 4.5 8.2a4.5 4.5 0 0 1-9 0c0-2.6 1.7-5 4.5-8.2Z" />
      </svg>
    );
  }
  if (id === "angry") {
    return (
      <svg {...svg}>
        <path d="M13 3 6 13h5l-1 8 8-11h-5l0-7Z" />
      </svg>
    );
  }
  if (id === "anxious") {
    return (
      <svg {...svg}>
        <circle cx="12" cy="12" r="2" />
        <path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5" />
        <path d="M7.2 7.2a7 7 0 1 0 9.6 9.6" />
      </svg>
    );
  }
  return (
    <svg {...svg}>
      <path d="M4 13c2.2-4 3.4-4 5.2 0s3 4 5.2 0 3-4 5.4 0" />
      <path d="M12 8.5v.2M8.5 6.5v.2M15.5 6.5v.2" />
    </svg>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3.5V7M16 3.5V7M4 10h16" />
    </svg>
  );
}

export function YearIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M5 19V9M9 19V5M13 19v-7M17 19V8" />
    </svg>
  );
}

export function TrendIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 16c2.2-4.5 3.8-4.5 5.5 0S13 20 16 12s2.2-6 4-6" />
    </svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="11" cy="11" r="6" />
      <path d="m16 16 4 4" />
    </svg>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4 18 18M18 6l-1.6 1.6M7.6 16.4 6 18" />
    </svg>
  );
}
