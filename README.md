# Stock Signals

Backend API that monitors your stock portfolio and emails you when a stock's price drops below its 200-day Simple Moving Average (SMA) — a classic value buy signal.

## Stack

- **Runtime**: TypeScript + Vercel Serverless Functions
- **Database**: [Neon](https://neon.tech) (Postgres) via [Drizzle ORM](https://orm.drizzle.team)
- **Stock Data**: [Twelve Data](https://twelvedata.com) (free tier: 800 credits/day)
- **Email**: [Resend](https://resend.com) (free tier: 100 emails/day)
- **Cron**: Vercel Cron Jobs (runs weekdays at 9 PM UTC / 4 PM ET)

## Setup

### 1. Clone and install

```bash
git clone <your-repo-url>
cd stock-signals
npm install
```

### 2. Get API keys

- **Twelve Data**: Sign up at [twelvedata.com](https://twelvedata.com) (free)
- **Resend**: Sign up at [resend.com](https://resend.com) (free)
- **Neon**: Create a project at [neon.tech](https://neon.tech) and copy the pooled connection string

### 3. Configure environment variables

Copy `.env.example` to `.env` and fill in the values:

```
TWELVE_DATA_API_KEY=your_key
DATABASE_URL=postgres://user:pass@host/db?sslmode=require
RESEND_API_KEY=re_your_key
CRON_SECRET=a_random_secret_string
ALERT_EMAIL=you@example.com
```

Set the same variables in your Vercel project settings.

### 4. Apply the schema

```bash
npm run db:migrate
```

This applies the migrations in [`drizzle/`](drizzle/) to your Neon database. The schema lives in [`lib/db/schema.ts`](lib/db/schema.ts); after editing it, run `npm run db:generate` to create a new migration, then `npm run db:migrate` to apply it.

### 5. Deploy

```bash
npx vercel --prod
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/stocks` | List all portfolio stocks |
| POST | `/api/stocks` | Add a stock (`{ "symbol": "AAPL" }`) |
| DELETE | `/api/stocks/:id` | Remove a stock by ID |
| GET | `/api/stocks/alerts` | List recent buy signals |

## How it works

1. A Vercel cron job runs at **9 PM UTC on weekdays** (after US market close).
2. For each stock in your portfolio, it fetches the current price and 200-day SMA from Twelve Data.
3. If the price is **below** the SMA, it sends you an email via Resend and logs an alert (every day the price stays below — not just on the crossover).

## Testing

```bash
npm test
```

## Rate Limits

- **Twelve Data free tier**: 800 credits/day, 8 requests/min. Each stock uses 2 credits (quote + SMA). A 25-stock portfolio uses 50 credits/day.
- **Resend free tier**: 100 emails/day. More than enough for stock alerts.
- **Vercel free tier**: 2 cron jobs, once daily. This app uses 1.
