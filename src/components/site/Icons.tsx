/* Hand-drawn stroke icons: one 1.5 px stroke at 20 px, round caps and joins. Decorative: always aria-hidden. */
const P = { width: 20, height: 20, viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true as const };

export const Icon = {
  /** the mark's idea: a solid coin and its outline twin */
  twin: () => (
    <svg {...P}>
      <circle cx="12.5" cy="10" r="5" />
      <circle cx="7.5" cy="10" r="5" fill="currentColor" stroke="none" />
    </svg>
  ),
  hash: () => (
    <svg {...P}>
      <path d="M7.5 3.5l-1.5 13M14 3.5l-1.5 13M3.5 7.5h13M3 12.5h13" />
    </svg>
  ),
  tx: () => (
    <svg {...P}>
      <path d="M4 7h11l-3-3M16 13H5l3 3" />
    </svg>
  ),
  wallet: () => (
    <svg {...P}>
      <rect x="3" y="5" width="14" height="11" rx="2.5" />
      <path d="M13 10.5h4M5 5l7.5-2 1 2" />
    </svg>
  ),
  coin: () => (
    <svg {...P}>
      <circle cx="10" cy="10" r="6.5" />
      <path d="M10 6.5v7M8 8.5c0-1 1-1.5 2-1.5s2 .5 2 1.5-1 1.3-2 1.5-2 .5-2 1.5 1 1.5 2 1.5 2-.5 2-1.5" />
    </svg>
  ),
  link: () => (
    <svg {...P}>
      <path d="M8.5 11.5a3 3 0 004.2 0l2.6-2.6a3 3 0 00-4.2-4.2l-.9.9M11.5 8.5a3 3 0 00-4.2 0L4.7 11.1a3 3 0 004.2 4.2l.9-.9" />
    </svg>
  ),
  pools: () => (
    <svg {...P}>
      <path d="M3 13c2 0 2-1.5 3.5-1.5S8 13 10 13s2-1.5 3.5-1.5S15 13 17 13M3 8c2 0 2-1.5 3.5-1.5S8 8 10 8s2-1.5 3.5-1.5S15 8 17 8" />
    </svg>
  ),
  eye: () => (
    <svg {...P}>
      <path d="M2.5 10s2.7-5 7.5-5 7.5 5 7.5 5-2.7 5-7.5 5-7.5-5-7.5-5z" />
      <circle cx="10" cy="10" r="2.2" />
    </svg>
  ),
  scale: () => (
    <svg {...P}>
      <path d="M10 3.5v13M5 16.5h10M4 6.5h12M4 6.5l-2 5h4zM16 6.5l-2 5h4z" />
    </svg>
  ),
  rule: () => (
    <svg {...P}>
      <rect x="3.5" y="3.5" width="13" height="13" rx="2.5" />
      <path d="M7 10.2l2 2 4-4.4" />
    </svg>
  ),
  count: () => (
    <svg {...P}>
      <path d="M4.5 16V9M8.5 16V5M12.5 16v-5M16.5 16V7" />
    </svg>
  ),
  share: () => (
    <svg {...P}>
      <path d="M10 12.5V3.5M6.5 7L10 3.5 13.5 7M4.5 11v4a1.5 1.5 0 001.5 1.5h8a1.5 1.5 0 001.5-1.5v-4" />
    </svg>
  ),
  tick: () => (
    <svg {...P} width={16} height={16}>
      <path d="M4.5 10.5l3.2 3 7.8-8" />
    </svg>
  ),
};
