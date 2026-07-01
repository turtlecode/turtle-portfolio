export interface Position {
  id: string;
  ticker: string;
  name: string;
  quantity: number;
  avgCost: number;
  currentPrice: number;
  // Computed values
  value?: number;
  costBasis?: number;
  pl?: number;
  plPercent?: number;
  weight?: number;
}

export interface DailySnapshot {
  date: string; // YYYY-MM-DD
  portfolioValue: number;
  qqqPrice: number;
  portfolioReturnPercent: number;
  qqqReturnPercent: number;
}

export interface TradeNote {
  id: string;
  timestamp: string; // ISO string or formatted date
  content: string;
}

export interface PortfolioConfig {
  hasConfigured: boolean;
  viewerPasswordHash: string;
  adminPasswordHash: string;
  encryptedMasterKeyViewer: string; // Master key encrypted with viewer key
  encryptedMasterKeyAdmin: string;  // Master key encrypted with admin key
  salt: string; // Salt used for PBKDF2 key derivation
}
