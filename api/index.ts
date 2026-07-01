import express from 'express';
import dotenv from 'dotenv';

dotenv.config();

const app = express();

interface CachedQuote {
  price: number;
  change: number;
  changePercent: number;
  previousClose: number;
  timestamp: number;
}

// In-memory cache for ticker quotes
const quoteCache: Record<string, CachedQuote> = {};
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

app.get('/api/quotes', async (req, res) => {
  const symbolsQuery = req.query.symbols as string;
  if (!symbolsQuery) {
    return res.status(400).json({ error: 'Symbols query parameter is required' });
  }

  const symbols = symbolsQuery
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((s) => s.length > 0);

  if (symbols.length === 0) {
    return res.status(400).json({ error: 'No valid symbols provided' });
  }

  const apiKey = process.env.FINNHUB_API_KEY;
  const results: Record<
    string,
    {
      price: number;
      change: number;
      changePercent: number;
      previousClose: number;
      source: 'cache' | 'api' | 'fallback';
    }
  > = {};
  const now = Date.now();

  try {
    const fetchPromises = symbols.map(async (symbol) => {
      // 1. Check cache first
      const cached = quoteCache[symbol];
      if (cached && now - cached.timestamp < CACHE_TTL) {
        results[symbol] = {
          price: cached.price,
          change: cached.change,
          changePercent: cached.changePercent,
          previousClose: cached.previousClose,
          source: 'cache',
        };
        return;
      }

      // 2. Fetch from Finnhub if key is available
      if (apiKey && apiKey.trim() !== '' && apiKey !== 'YOUR_FINNHUB_API_KEY') {
        try {
          const response = await fetch(
            `https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${apiKey}`
          );
          if (!response.ok) {
            throw new Error(`Finnhub API error: ${response.status}`);
          }
          const data = (await response.json()) as any;
          
          if (data && typeof data.c === 'number' && data.c !== 0) {
            const price = data.c;
            const change = typeof data.d === 'number' ? data.d : 0;
            const changePercent = typeof data.dp === 'number' ? data.dp : 0;
            const previousClose = typeof data.pc === 'number' ? data.pc : price;

            quoteCache[symbol] = {
              price,
              change,
              changePercent,
              previousClose,
              timestamp: now,
            };
            results[symbol] = {
              price,
              change,
              changePercent,
              previousClose,
              source: 'api',
            };
            return;
          }
        } catch (apiError) {
          console.error(`Failed to fetch price for ${symbol} from Finnhub API:`, apiError);
        }
      }

      // 2b. Fallback to unauthenticated Yahoo Finance chart API for highly accurate real-time data
      if (!results[symbol]) {
        try {
          const yahooRes = await fetch(
            `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}`,
            {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
                'Accept': 'application/json'
              }
            }
          );
          if (yahooRes.ok) {
            const data = (await yahooRes.json()) as any;
            const meta = data?.chart?.result?.[0]?.meta;
            if (meta && typeof meta.regularMarketPrice === 'number') {
              const price = meta.regularMarketPrice;
              const previousClose = typeof meta.previousClose === 'number' 
                ? meta.previousClose 
                : (typeof meta.chartPreviousClose === 'number' ? meta.chartPreviousClose : price);
              const change = price - previousClose;
              const changePercent = previousClose > 0 ? (change / previousClose) * 100 : 0;

              quoteCache[symbol] = {
                price,
                change,
                changePercent,
                previousClose,
                timestamp: now,
              };
              results[symbol] = {
                price,
                change,
                changePercent,
                previousClose,
                source: 'api',
              };
              return;
            }
          }
        } catch (yahooError) {
          console.error(`Failed to fetch price for ${symbol} from Yahoo Finance:`, yahooError);
        }
      }

      // 3. Fallback to cached value (even if expired) or standard fallback prices
      if (cached) {
        results[symbol] = {
          price: cached.price,
          change: cached.change,
          changePercent: cached.changePercent,
          previousClose: cached.previousClose,
          source: 'cache',
        };
      } else {
        const fallbacks: Record<string, { price: number; changePercent: number }> = {
          NVDA: { price: 130.50, changePercent: 1.25 },
          MSFT: { price: 420.20, changePercent: -0.45 },
          AAPL: { price: 180.15, changePercent: 0.85 },
          GOOGL: { price: 356.85, changePercent: 1.10 },
          GOOG: { price: 356.85, changePercent: 1.10 },
          AMZN: { price: 185.30, changePercent: -0.20 },
          TSLA: { price: 190.80, changePercent: -2.40 },
          QQQ: { price: 727.77, changePercent: -1.19 },
          SPY: { price: 540.20, changePercent: -0.58 },
          CRBS: { price: 220.00, changePercent: 1.45 },
        };
        
        const config = fallbacks[symbol] || { price: 100.0, changePercent: 0.0 };
        const price = config.price;
        const changePercent = config.changePercent;
        const previousClose = price / (1 + changePercent / 100);
        const change = price - previousClose;

        results[symbol] = {
          price,
          change,
          changePercent,
          previousClose,
          source: 'fallback',
        };
      }
    });

    await Promise.all(fetchPromises);
    return res.json({ quotes: results });
  } catch (err: any) {
    console.error('Error in /api/quotes endpoint:', err);
    return res.status(500).json({ error: 'Internal server error', message: err.message });
  }
});

// For Vercel Serverless Function compatibility, we export the Express app
export default app;
