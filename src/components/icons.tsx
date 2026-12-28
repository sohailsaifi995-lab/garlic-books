const PATHS: Record<string, React.ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z" />,
  orders: <path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />,
  deliveries: (
    <>
      <path d="M2 6h12v10H2zM14 10h4l3 3v3h-7" />
      <circle cx="6" cy="18" r="2" />
      <circle cx="17" cy="18" r="2" />
    </>
  ),
  dues: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18M16 15h2" />
    </>
  ),
  customers: (
    <>
      <circle cx="9" cy="8" r="4" />
      <path d="M2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 8M22 21c0-3-1.5-5-4-6" />
    </>
  ),
  stock: <path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10" />,
  mandi: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  labour: (
    <>
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21v-1a8 8 0 0 1 16 0v1" />
    </>
  ),
  profit: <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  expenses: <path d="M6 3h12v18H6zM9 8h6M9 12h6M9 16h3" />,
  calculator: (
    <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <path d="M8 7h8M8 12h1M12 12h1M8 16h1M12 16h1M16 12v4" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
    </>
  ),
  health: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  closing: <path d="M12 3v3M5 6h14M5 6l-3 7h6zM19 6l-3 7h6zM12 6v14M7 20h10" />,
  bulb: <path d="M12.6 2.500c-.3 2.500-1 4-3 5.300C6 10.200 3.500 12.300 3.500 15.800c0 3.700 3.700 5.700 8.500 5.700s8.500-2 8.500-5.700c0-3.500-2.500-5.600-6.100-8C13.200 7 13.300 5 14 2.800M12 8.500c-3 3.200-3.600 8-1.800 13M12 8.500c3 3.200 3.600 8 1.800 13" />,
  phone: <path d="M6 3h3l2 5-2.500 1.500a11 11 0 0 0 6 6L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z" />,
  alert: <path d="M12 8v5M12 16.500v.1M10.500 4 2.500 18a1.700 1.700 0 0 0 1.500 2.500h16a1.700 1.700 0 0 0 1.500-2.500L13.500 4a1.700 1.700 0 0 0-3 0z" />,
  clock: <path d="M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" />,
  next: <path d="M9 5l7 7-7 7" />,
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="M15 5l-7 7 7 7" />,
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  check: <path d="M5 12l5 5 9-10" />,
  logout: <path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10" />,
  drive: <path d="M8 3h8l6 10-4 7H6l-4-7zM8 3l6 10M16 3l-6 10M2 13h20" />,
};

export function Icon({ name, size = 22, className = "" }: { name: string; size?: number; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {PATHS[name]}
    </svg>
  );
}
