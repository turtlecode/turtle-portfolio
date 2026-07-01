import { Position, DailySnapshot, TradeNote, PortfolioConfig } from './types';
import {
  deriveKey,
  generateRandomHex,
  hashPassword,
  encryptData,
  decryptData
} from './cryptoUtils';
import { getPortfolioDocRef } from './firebase';
import { setDoc, onSnapshot } from 'firebase/firestore';

const CONFIG_KEY = 'portfolio_config';
const PUBLIC_POSITIONS_KEY = 'portfolio_public_positions';
const ENCRYPTED_PRIVATE_POSITIONS_KEY = 'portfolio_encrypted_private_positions';
const CASH_KEY = 'portfolio_cash_balance';
const NOTES_KEY = 'portfolio_trade_notes';
const SNAPSHOTS_KEY = 'portfolio_snapshots';

/**
 * Pushes the current localStorage state of the portfolio to Google Cloud Firestore
 */
export async function syncToCloud() {
  try {
    const docRef = getPortfolioDocRef();
    const config = localStorage.getItem(CONFIG_KEY);
    const publicPositions = localStorage.getItem(PUBLIC_POSITIONS_KEY);
    const encryptedPrivate = localStorage.getItem(ENCRYPTED_PRIVATE_POSITIONS_KEY);
    const cash = localStorage.getItem(CASH_KEY);
    const notes = localStorage.getItem(NOTES_KEY);
    const snapshots = localStorage.getItem(SNAPSHOTS_KEY);

    await setDoc(docRef, {
      config: config ? JSON.parse(config) : null,
      public_positions: publicPositions ? JSON.parse(publicPositions) : [],
      encrypted_private_positions: encryptedPrivate || '',
      cash_balance: cash ? parseFloat(cash) : 0,
      trade_notes: notes ? JSON.parse(notes) : [],
      snapshots: snapshots ? JSON.parse(snapshots) : [],
      updatedAt: Date.now()
    }, { merge: true });
    console.log('Portfolio successfully synchronized to Google Cloud Firestore.');
  } catch (e) {
    console.error('Error synchronizing portfolio to Google Cloud Firestore:', e);
  }
}

/**
 * Subscribes to real-time changes of the Firestore portfolio document
 */
export function subscribeToCloudPortfolio(
  onSyncComplete: (data: {
    configured: boolean;
    publicPositions: Position[];
    cash: number;
    notes: TradeNote[];
    snapshots: DailySnapshot[];
  }) => void,
  onError?: (err: string) => void
) {
  const docRef = getPortfolioDocRef();

  return onSnapshot(
    docRef,
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();

        // Sync received data back to localStorage to maintain local capability
        if (data.config) {
          localStorage.setItem(CONFIG_KEY, JSON.stringify(data.config));
        }
        if (data.public_positions) {
          localStorage.setItem(PUBLIC_POSITIONS_KEY, JSON.stringify(data.public_positions));
        }
        if (data.encrypted_private_positions !== undefined) {
          if (data.encrypted_private_positions) {
            localStorage.setItem(ENCRYPTED_PRIVATE_POSITIONS_KEY, data.encrypted_private_positions);
          } else {
            localStorage.removeItem(ENCRYPTED_PRIVATE_POSITIONS_KEY);
          }
        }
        if (data.cash_balance !== undefined) {
          localStorage.setItem(CASH_KEY, data.cash_balance.toString());
        }
        if (data.trade_notes) {
          localStorage.setItem(NOTES_KEY, JSON.stringify(data.trade_notes));
        }
        if (data.snapshots) {
          localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(data.snapshots));
        }

        // Mark that we initialized
        localStorage.setItem('portfolio_empty_v2_initialized', 'true');

        // Trigger callback to update React state
        onSyncComplete({
          configured: !!data.config,
          publicPositions: data.public_positions || [],
          cash: data.cash_balance || 0,
          notes: data.trade_notes || [],
          snapshots: data.snapshots || []
        });
      } else {
        // If Firestore is empty but we have local data, upload it to seed the Firestore database
        if (isPortfolioConfigured()) {
          syncToCloud();
        } else {
          // If both local and cloud databases are empty, configure the default portfolio and push it to the cloud
          configurePortfolio('viewer123', 'admin123');
        }
      }
    },
    (err) => {
      console.error('Firestore subscription error:', err);
      if (onError) onError(err.message);
    }
  );
}


// Basic fallback pricing map used if the Finnhub API is missing or rate-limited
export const FALLBACK_PRICES: Record<string, number> = {
  NVDA: 130.50,
  MSFT: 420.20,
  AAPL: 180.15,
  GOOGL: 175.40,
  AMZN: 185.30,
  TSLA: 190.80,
  QQQ: 440.50,
  SPY: 510.20,
};

/**
 * Check if the portfolio is configured (passwords set up)
 */
export function isPortfolioConfigured(): boolean {
  return localStorage.getItem(CONFIG_KEY) !== null;
}

/**
 * Retrieve the current portfolio configuration (metadata, hashes, encrypted master keys)
 */
export function getPortfolioConfig(): PortfolioConfig | null {
  const config = localStorage.getItem(CONFIG_KEY);
  if (!config) return null;
  try {
    return JSON.parse(config);
  } catch (e) {
    return null;
  }
}

/**
 * Initialize passwords and generate encrypted master keys
 */
export function configurePortfolio(viewerPass: string, adminPass: string): string {
  const salt = generateRandomHex(128); // 128-bit salt
  const masterKey = generateRandomHex(256); // 256-bit master key

  // Derive keys from passwords
  const viewerKey = deriveKey(viewerPass, salt);
  const adminKey = deriveKey(adminPass, salt);

  // Encrypt the master key with derived keys
  const encryptedMasterKeyViewer = encryptData(masterKey, viewerKey);
  const encryptedMasterKeyAdmin = encryptData(masterKey, adminKey);

  // Compute password hashes for verification
  const viewerPasswordHash = hashPassword(viewerPass);
  const adminPasswordHash = hashPassword(adminPass);

  const config: PortfolioConfig = {
    hasConfigured: true,
    viewerPasswordHash,
    adminPasswordHash,
    encryptedMasterKeyViewer,
    encryptedMasterKeyAdmin,
    salt
  };

  localStorage.setItem(CONFIG_KEY, JSON.stringify(config));

  // Pre-seed default public and private positions so the user sees a beautiful starting portfolio
  const defaultPublic: Position[] = [];

  const defaultPrivate: Position[] = [];

  const defaultNotes: TradeNote[] = [];

  // Save public positions (plaintext) and cash
  localStorage.setItem(PUBLIC_POSITIONS_KEY, JSON.stringify(defaultPublic));
  localStorage.setItem(CASH_KEY, '0'); // $0 Cash
  localStorage.setItem(NOTES_KEY, JSON.stringify(defaultNotes));

  // Encrypt and save private positions
  const encryptedPrivate = encryptData(JSON.stringify(defaultPrivate), masterKey);
  localStorage.setItem(ENCRYPTED_PRIVATE_POSITIONS_KEY, encryptedPrivate);

  // Pre-generate 365 days of historical daily performance snapshots
  generateHistoricalSnapshots(defaultPublic, defaultPrivate, 0);

  syncToCloud();
  return masterKey;
}

/**
 * Verifies password and returns decrypted masterKey and role (viewer or admin)
 */
export function authenticatePassword(password: string): { masterKey: string; role: 'viewer' | 'admin' } | null {
  const config = getPortfolioConfig();
  if (!config) return null;

  const enteredHash = hashPassword(password);

  if (enteredHash === config.adminPasswordHash) {
    const adminKey = deriveKey(password, config.salt);
    try {
      const masterKey = decryptData(config.encryptedMasterKeyAdmin, adminKey);
      return { masterKey, role: 'admin' };
    } catch (e) {
      return null;
    }
  }

  if (enteredHash === config.viewerPasswordHash) {
    const viewerKey = deriveKey(password, config.salt);
    try {
      const masterKey = decryptData(config.encryptedMasterKeyViewer, viewerKey);
      return { masterKey, role: 'viewer' };
    } catch (e) {
      return null;
    }
  }

  return null;
}

/**
 * Load public positions (always plaintext)
 */
export function loadPublicPositions(): Position[] {
  const data = localStorage.getItem(PUBLIC_POSITIONS_KEY);
  if (!data) return [];
  try {
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

/**
 * Load decrypted private positions using active master key
 */
export function loadPrivatePositions(masterKey: string): Position[] {
  const data = localStorage.getItem(ENCRYPTED_PRIVATE_POSITIONS_KEY);
  if (!data) return [];
  try {
    const decrypted = decryptData(data, masterKey);
    return JSON.parse(decrypted);
  } catch (e) {
    console.error('Error decrypting private positions:', e);
    return [];
  }
}

/**
 * Save complete portfolio positions list (re-splits into public/private)
 */
export function savePositions(allPositions: Position[], masterKey: string) {
  // First 2 positions are public
  const publicPositions = allPositions.slice(0, 2);
  const privatePositions = allPositions.slice(2);

  localStorage.setItem(PUBLIC_POSITIONS_KEY, JSON.stringify(publicPositions));

  if (privatePositions.length > 0) {
    const encrypted = encryptData(JSON.stringify(privatePositions), masterKey);
    localStorage.setItem(ENCRYPTED_PRIVATE_POSITIONS_KEY, encrypted);
  } else {
    localStorage.removeItem(ENCRYPTED_PRIVATE_POSITIONS_KEY);
  }

  syncToCloud();
}

/**
 * Cash Balance
 */
export function loadCashBalance(): number {
  const cashStr = localStorage.getItem(CASH_KEY);
  if (!cashStr) return 0;
  return parseFloat(cashStr) || 0;
}

export function saveCashBalance(cash: number) {
  localStorage.setItem(CASH_KEY, cash.toString());
  syncToCloud();
}

/**
 * Trade Notes
 */
export function loadTradeNotes(): TradeNote[] {
  const data = localStorage.getItem(NOTES_KEY);
  if (!data) return [];
  try {
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

export function saveTradeNotes(notes: TradeNote[]) {
  localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
  syncToCloud();
}

/**
 * Historical performance snapshots
 */
export function loadSnapshots(): DailySnapshot[] {
  const data = localStorage.getItem(SNAPSHOTS_KEY);
  if (!data) return [];
  try {
    return JSON.parse(data);
  } catch (e) {
    return [];
  }
}

export function saveSnapshots(snapshots: DailySnapshot[]) {
  localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snapshots));
  syncToCloud();
}

/**
 * Record a snapshot for today
 */
export function recordDailySnapshot(portfolioValue: number, qqqPrice: number) {
  const snapshots = loadSnapshots();
  const todayStr = new Date().toISOString().split('T')[0];

  // Avoid duplicate snapshot for today
  const filtered = snapshots.filter(s => s.date !== todayStr);

  // If there are previous snapshots, calculate returns based on initial baseline.
  // Otherwise, set returns to 0
  let portfolioReturnPercent = 0;
  let qqqReturnPercent = 0;

  if (snapshots.length > 0) {
    const baseline = snapshots[0];
    portfolioReturnPercent = ((portfolioValue - baseline.portfolioValue) / baseline.portfolioValue) * 100;
    qqqReturnPercent = ((qqqPrice - baseline.qqqPrice) / baseline.qqqPrice) * 100;
  }

  const newSnapshot: DailySnapshot = {
    date: todayStr,
    portfolioValue,
    qqqPrice,
    portfolioReturnPercent,
    qqqReturnPercent
  };

  saveSnapshots([...filtered, newSnapshot]);
}

export function regenerateHistoricalSnapshots(
  publicPos: Position[],
  privatePos: Position[],
  cash: number,
  currentPortfolioVal: number,
  currentQQQPrice: number
): DailySnapshot[] {
  const totalDays = 365;
  const now = new Date();

  let portfolioVal = currentPortfolioVal;
  let qqqPrice = currentQQQPrice;

  const tempSnapshots: DailySnapshot[] = [];

  for (let i = 0; i <= totalDays; i++) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const dateStr = d.toISOString().split('T')[0];

    if (i === 0) {
      tempSnapshots.push({
        date: dateStr,
        portfolioValue: Math.round(portfolioVal * 100) / 100,
        qqqPrice: Math.round(qqqPrice * 100) / 100,
        portfolioReturnPercent: 0,
        qqqReturnPercent: 0,
      });
    } else {
      // De-escalate prices backward.
      // Dynamic random walk going backwards (slightly negative growth backwards, representing growth forward)
      const portChangeBackward = 1 - (Math.random() * 3.1 - 1.55 + 0.05) / 100;
      const qqqChangeBackward = 1 - (Math.random() * 2.8 - 1.4 + 0.04) / 100;

      portfolioVal *= portChangeBackward;
      qqqPrice *= qqqChangeBackward;

      if (portfolioVal < cash) portfolioVal = cash + (Math.random() * 100);
      if (portfolioVal < 0) portfolioVal = 0;
      if (qqqPrice < 100) qqqPrice = 100;

      tempSnapshots.push({
        date: dateStr,
        portfolioValue: Math.round(portfolioVal * 100) / 100,
        qqqPrice: Math.round(qqqPrice * 100) / 100,
        portfolioReturnPercent: 0,
        qqqReturnPercent: 0,
      });
    }
  }

  // Reverse so that oldest is first
  const chronological = tempSnapshots.reverse();

  // Compute returns relative to the first day of this generated year (chronological[0])
  const baseline = chronological[0];
  const finalSnapshots = chronological.map((snap) => {
    const portfolioReturnPercent = baseline.portfolioValue > 0
      ? ((snap.portfolioValue - baseline.portfolioValue) / baseline.portfolioValue) * 100
      : 0;
    const qqqReturnPercent = baseline.qqqPrice > 0
      ? ((snap.qqqPrice - baseline.qqqPrice) / baseline.qqqPrice) * 100
      : 0;

    return {
      ...snap,
      portfolioReturnPercent: Math.round(portfolioReturnPercent * 100) / 100,
      qqqReturnPercent: Math.round(qqqReturnPercent * 100) / 100,
    };
  });

  saveSnapshots(finalSnapshots);
  return finalSnapshots;
}

/**
 * Helper to generate 365 days of realistic daily historical snapshots
 */
function generateHistoricalSnapshots(publicPos: Position[], privatePos: Position[], cash: number) {
  const publicCost = publicPos.reduce((sum, p) => sum + (p.quantity * p.avgCost), 0);
  const privateCost = privatePos.reduce((sum, p) => sum + (p.quantity * p.avgCost), 0);
  const initialBaseValue = publicCost + privateCost + cash;

  // If user has zero positions yet, seed with a realistic 10,000 USD base
  const startVal = initialBaseValue > 0 ? initialBaseValue : 10000;
  regenerateHistoricalSnapshots(publicPos, privatePos, cash, startVal, 727.77);
}

/**
 * Update viewer and admin passwords by re-encrypting the active masterKey
 */
export function updatePasswords(masterKey: string, newViewerPass: string, newAdminPass: string) {
  const config = getPortfolioConfig();
  if (!config) throw new Error('Portfolio not configured');

  const salt = config.salt;

  // Derive keys from new passwords
  const viewerKey = deriveKey(newViewerPass, salt);
  const adminKey = deriveKey(newAdminPass, salt);

  // Re-encrypt the existing master key with new derived keys
  const encryptedMasterKeyViewer = encryptData(masterKey, viewerKey);
  const encryptedMasterKeyAdmin = encryptData(masterKey, adminKey);

  // Compute new password hashes
  const viewerPasswordHash = hashPassword(newViewerPass);
  const adminPasswordHash = hashPassword(newAdminPass);

  const updatedConfig: PortfolioConfig = {
    ...config,
    viewerPasswordHash,
    adminPasswordHash,
    encryptedMasterKeyViewer,
    encryptedMasterKeyAdmin
  };

  localStorage.setItem(CONFIG_KEY, JSON.stringify(updatedConfig));
  syncToCloud();
}
