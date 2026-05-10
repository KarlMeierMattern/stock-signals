import type { CheckResult } from "../lib/sma-checker";

const mockGetStockData = jest.fn();
const mockSendSignalEmail = jest.fn();
const mockSelect = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();

jest.mock("../lib/twelve-data", () => ({
  getStockData: (...args: unknown[]) => mockGetStockData(...args),
  delay: () => Promise.resolve(),
}));

jest.mock("../lib/email", () => ({
  sendSignalEmail: (...args: unknown[]) => mockSendSignalEmail(...args),
}));

jest.mock("../lib/db", () => ({
  getDb: () => ({
    select: (...args: unknown[]) => mockSelect(...args),
    insert: (...args: unknown[]) => mockInsert(...args),
    update: (...args: unknown[]) => mockUpdate(...args),
  }),
}));

jest.mock("../lib/env", () => ({
  getEnv: () => ({
    TWELVE_DATA_API_KEY: "test",
    DATABASE_URL: "postgres://test",
    RESEND_API_KEY: "test",
    CRON_SECRET: "test",
    ALERT_EMAIL: "test@example.com",
  }),
}));

import { checkAllStocks } from "../lib/sma-checker";

// Drizzle query builders are thenable — awaiting one runs the query.
// This mock builder is chainable AND thenable, resolving to `value`.
function thenableBuilder(value: unknown) {
  const builder: Record<string, jest.Mock | unknown> = {};
  const chain = jest.fn(() => builder);
  builder.from = chain;
  builder.where = chain;
  builder.set = chain;
  builder.values = chain;
  builder.orderBy = chain;
  builder.limit = chain;
  builder.returning = chain;
  builder.then = (
    onFulfilled?: (v: unknown) => unknown,
    onRejected?: (e: unknown) => unknown,
  ) => Promise.resolve(value).then(onFulfilled, onRejected);
  return builder;
}

describe("checkAllStocks", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockInsert.mockReturnValue(thenableBuilder(undefined));
    mockUpdate.mockReturnValue(thenableBuilder(undefined));
  });

  it("returns empty array when no stocks in portfolio", async () => {
    mockSelect.mockReturnValueOnce(thenableBuilder([]));

    const results = await checkAllStocks();
    expect(results).toEqual([]);
  });

  it("alerts on crossover from above to below SMA", async () => {
    const stocks = [
      { id: "1", symbol: "AAPL", name: "Apple", lastSmaStatus: "above" },
    ];
    mockSelect.mockReturnValueOnce(thenableBuilder(stocks));

    mockGetStockData.mockResolvedValue({
      symbol: "AAPL",
      name: "Apple Inc.",
      price: 145.0,
      sma200: 150.0,
    });
    mockSendSignalEmail.mockResolvedValue(undefined);

    const results = await checkAllStocks();

    expect(results).toHaveLength(1);
    expect(results[0].alerted).toBe(true);
    expect(results[0].status).toBe("below");
    expect(mockSendSignalEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        symbol: "AAPL",
        price: 145.0,
        sma200: 150.0,
      }),
    );
    expect(mockInsert).toHaveBeenCalled();
  });

  it("alerts every day when price is below SMA (even if already below)", async () => {
    const stocks = [
      { id: "1", symbol: "AAPL", name: "Apple", lastSmaStatus: "below" },
    ];
    mockSelect.mockReturnValueOnce(thenableBuilder(stocks));

    mockGetStockData.mockResolvedValue({
      symbol: "AAPL",
      name: "Apple Inc.",
      price: 145.0,
      sma200: 150.0,
    });
    mockSendSignalEmail.mockResolvedValue(undefined);

    const results = await checkAllStocks();

    expect(results).toHaveLength(1);
    expect(results[0].alerted).toBe(true);
    expect(results[0].status).toBe("below");
    expect(mockSendSignalEmail).toHaveBeenCalled();
    expect(mockInsert).toHaveBeenCalled();
  });

  it("does not alert when price is above SMA", async () => {
    const stocks = [
      { id: "1", symbol: "AAPL", name: "Apple", lastSmaStatus: null },
    ];
    mockSelect.mockReturnValueOnce(thenableBuilder(stocks));

    mockGetStockData.mockResolvedValue({
      symbol: "AAPL",
      name: "Apple Inc.",
      price: 160.0,
      sma200: 150.0,
    });

    const results = await checkAllStocks();

    expect(results).toHaveLength(1);
    expect(results[0].alerted).toBe(false);
    expect(results[0].status).toBe("above");
    expect(mockSendSignalEmail).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("handles API errors gracefully per stock", async () => {
    const stocks = [
      { id: "1", symbol: "BAD", name: null, lastSmaStatus: null },
    ];
    mockSelect.mockReturnValueOnce(thenableBuilder(stocks));

    mockGetStockData.mockRejectedValue(new Error("Symbol not found"));

    const results = await checkAllStocks();

    expect(results).toHaveLength(1);
    expect(results[0].error).toBe("Symbol not found");
    expect(results[0].alerted).toBe(false);
  });
});

// Suppress unused import warning
const _unused: CheckResult | undefined = undefined;
void _unused;
