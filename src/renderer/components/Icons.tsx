import React from 'react';

interface IconProps {
  size?: number;
  className?: string;
}

export const PinDesktopIcon: React.FC<IconProps & { active?: boolean }> = ({
  size = 15,
  active = false,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {active ? (
      <>
        <rect x="2.25" y="2.75" width="11.5" height="8" rx="2" fill="currentColor" fillOpacity="0.18" />
        <path d="M5.5 13.25h5" />
        <path d="M8 10.75v2.5" />
      </>
    ) : (
      <>
        <path d="M9.6 2.6l3.8 3.8-1.4 1.4-1.2-.4-2.4 2.4.4 2-1.2 1.2-2.2-2.2-2.6 2.6" />
        <path d="M5.4 10.6L3.2 8.4l1.2-1.2 2 .4 2.4-2.4-.4-1.2 1.2-1.4z" fill="currentColor" fillOpacity="0.2" />
      </>
    )}
  </svg>
);

export const CollapsePillIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="2.25" y="5.25" width="11.5" height="5.5" rx="2.75" />
    <path d="M5.75 8h4.5" />
  </svg>
);

export const SettingsGearIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="8" cy="8" r="2.2" />
    <path d="M8 1.9v1.3M8 12.8v1.3M3.68 3.68l.92.92M11.4 11.4l.92.92M1.9 8h1.3M12.8 8h1.3M3.68 12.32l.92-.92M11.4 4.6l.92-.92" />
  </svg>
);

export const StarIcon: React.FC<IconProps & { filled?: boolean }> = ({
  size = 14,
  filled = false,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M8 2.2l1.78 3.6 3.97.58-2.88 2.8.68 3.96L8 11.27l-3.55 1.87.68-3.96-2.88-2.8 3.97-.58L8 2.2z" />
  </svg>
);

export const CloseIcon: React.FC<IconProps> = ({ size = 13, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4.25 4.25l7.5 7.5M11.75 4.25l-7.5 7.5" />
  </svg>
);

export const ChevronIcon: React.FC<IconProps & { direction?: 'right' | 'down' | 'up' }> = ({
  size = 13,
  direction = 'right',
  className,
}) => {
  const rotate = direction === 'down' ? 90 : direction === 'up' ? -90 : 0;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{
        transform: `rotate(${rotate}deg)`,
        transition: 'transform 200ms cubic-bezier(0.2, 0, 0, 1)',
      }}
      aria-hidden="true"
    >
      <path d="M6 3.75L10.25 8 6 12.25" />
    </svg>
  );
};

export const PlusIcon: React.FC<IconProps> = ({ size = 15, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M8 3.25v9.5M3.25 8h9.5" />
  </svg>
);

export const LockIcon: React.FC<IconProps & { locked?: boolean }> = ({
  size = 14,
  locked = false,
  className,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3.25" y="7.25" width="9.5" height="6.5" rx="2" />
    {locked ? (
      <path d="M5.25 7.25V5.25a2.75 2.75 0 015.5 0v2" />
    ) : (
      <path d="M5.25 7.25V5.25a2.75 2.75 0 015.3-.95" />
    )}
  </svg>
);

export const ArrowTodayIcon: React.FC<IconProps> = ({ size = 12, className }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M3.5 8h9M9 4.5L12.5 8 9 11.5" />
  </svg>
);

export const CheckMarkSvg: React.FC<{ checked: boolean }> = ({ checked }) => (
  <svg
    width="11"
    height="11"
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`check-svg ${checked ? 'is-checked' : ''}`}
    aria-hidden="true"
  >
    <path className="check-path" d="M2.4 6.2L4.9 8.7L9.6 3.5" />
  </svg>
);
