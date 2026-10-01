// The studio's projects, in display order. Each project renders its own card
// (it keeps its own brand inside it); this list drives the Projects section.
export interface Project {
  slug: "datum";
  // Shown on the project's tile, e.g. "01".
  index: string;
  url: string;
}

export const PROJECTS: readonly Project[] = [
  { slug: "datum", index: "01", url: "https://datum.bumalabs.net" },
];

export const DATUM_CHAINS = ["Ethereum", "Base", "BNB Chain", "Solana", "Arbitrum"] as const;
