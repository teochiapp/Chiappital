// Optional visual QA: start Vite, then run with PLAYWRIGHT_MODULE pointing to Playwright.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');

(async () => {
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 } });
  const errors = [];
  const requests = [];
  let tradesReads = 0;
  let failing = false;
  let closed = false;
  const trades = [
    { id: 1, symbol: 'AAPL', status: 'open', type: 'buy', portfolio_percentage: 12 },
    { id: 2, symbol: 'AAPL', status: 'open', type: 'buy', portfolio_percentage: 3 },
    { id: 3, symbol: 'MELI', status: 'open', type: 'buy', portfolio_percentage: 10 },
    { id: 4, symbol: 'RIVN', status: 'open', type: 'buy', portfolio_percentage: 5 },
    { id: 5, symbol: 'YPFD.BA', status: 'open', type: 'buy', portfolio_percentage: 4 },
    { id: 6, symbol: 'NVDA', status: 'closed', type: 'buy', portfolio_percentage: 6 },
    { id: 7, symbol: 'MSFT', status: 'open', type: 'sell', portfolio_percentage: 6 },
    { id: 8, symbol: 'TQQQ', status: 'open', type: 'buy', portfolio_percentage: 10 },
    { id: 9, symbol: 'SH', status: 'open', type: 'buy', portfolio_percentage: 10 }
  ];
  await context.addInitScript(() => {
    localStorage.setItem('st_token', 'fixture-only');
    localStorage.setItem('st_token_expiry', String(Date.now() + 3600000));
    localStorage.setItem('st_user', JSON.stringify({ id: 7, username: 'QA' }));
    if (!localStorage.getItem('st_account_type')) localStorage.setItem('st_account_type', 'propia');
    localStorage.setItem('chiappital_investment_locked', 'false');
  });
  await context.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (!url.pathname.startsWith('/api/')) {
      if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return route.continue();
      return route.abort();
    }
    let data = {};
    if (url.pathname === '/api/users/me') data = { id: 7, username: 'QA', email: 'qa@example.test' };
    else if (url.pathname === '/api/trades') {
      tradesReads++;
      data = { data: url.searchParams.get('account_type') === 'compartida' ? [] : trades.filter(t => !closed || t.symbol !== 'AAPL') };
    } else if (url.pathname === '/api/fundamentals') {
      if (failing) return route.fulfill({ status: 502, json: { error: 'La fuente no respondió.' } });
      const body = route.request().postDataJSON();
      requests.push(body);
      data = { symbols: body.symbols, instruments: Object.fromEntries(body.symbols.map(symbol => [symbol, symbol === 'YPFD.BA'
        ? { symbol, status: 'unavailable', reason: 'not_covered', fetchedAt: Date.now(), metrics: {} }
        : { symbol, status: 'ok', source: 'Finnhub', fetchedAt: Date.now(), stale: false,
          periods: { debtEquity: '2026-09-30' }, metrics: { pe: symbol === 'RIVN' ? -12 : 28.3, forwardPe: 24.7,
            revenueGrowth: symbol === 'MELI' ? 33.1 : 8.4, netMargin: 24.2, roe: 31.8, debtEquity: 0.71,
            peg: 1.8, marketCap: 3200000000000, eps: symbol === 'RIVN' ? -2 : 6.3, operatingMargin: 29.1,
            priceSales: 8.6, priceBook: 12.4, evEbitda: 21.3, epsGrowth: 12.8, dividendYield: null, currentRatio: 1.2 } }])) };
    } else if (url.pathname === '/api/alerts') data = [];
    else if (url.pathname === '/api/alerts/quotes') data = { quotes: {} };
    else if (url.pathname === '/api/alerts/ema21/check') data = { triggered: [], checks: [] };
    return route.fulfill({ json: data });
  });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const base = process.env.QA_URL || 'http://127.0.0.1:5173';
  const card = symbol => page.getByRole('article', { name: `Fundamentales de ${symbol}`, exact: true });
  const waitDone = () => page.getByRole('button', { name: 'Actualizar', exact: true }).waitFor();
  try {
    await page.goto(`${base}/fundamentales`);
    await waitDone();
    await card('AAPL').waitFor();
    assert.equal(await page.getByRole('article').count(), 4);
    assert.deepEqual(requests[0].symbols.sort(), ['AAPL', 'MELI', 'RIVN', 'YPFD.BA']);
    assert.match(await card('AAPL').innerText(), /15%/);
    assert.match(await card('RIVN').innerText(), /N\/S/);
    assert.match(await card('YPFD.BA').innerText(), /Información no disponible/);
    const nav = await page.locator('nav').innerText();
    assert.match(nav, /Macro\s+Fundamentales\s+Backtesting/);
    assert.equal(await card('AAPL').locator('details[open]').count(), 0);
    await card('AAPL').getByRole('button', { name: 'Explicar ROE', exact: true }).click();
    assert.match(await card('AAPL').innerText(), /Rentabilidad sobre el patrimonio/);
    await card('AAPL').getByRole('button', { name: 'Explicar ROE', exact: true }).click();
    await card('AAPL').locator('summary').click();
    assert.match(await card('AAPL').innerText(), /Dividend yield/);
    await card('AAPL').locator('summary').click();
    await page.screenshot({ path: path.join(os.tmpdir(), 'chiappital-fundamentals-desktop.png'), fullPage: true });
    for (const width of [1121, 1200, 1280]) {
      await page.setViewportSize({ width, height: 1050 });
      assert.equal(await page.locator('nav').evaluate(nav => nav.scrollWidth > nav.clientWidth + 1), false, `menu fits at ${width}px`);
    }
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.getByRole('textbox', { name: 'Filtrar empresas de tu cartera' }).fill('MELI');
    assert.equal(await page.getByRole('article').count(), 1);
    await page.getByRole('textbox', { name: 'Filtrar empresas de tu cartera' }).fill('');
    const reads = tradesReads;
    const fundamentalsReads = requests.length;
    await page.getByText('Macro', { exact: true }).click();
    await page.getByText('Fundamentales', { exact: true }).click();
    await waitDone();
    await card('AAPL').waitFor();
    assert.equal(tradesReads, reads, 'portfolio cache reused on navigation');
    assert.equal(requests.length, fundamentalsReads, 'fundamentals cache reused on navigation');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(os.tmpdir(), 'chiappital-fundamentals-mobile.png'), fullPage: true });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.getByRole('button', { name: 'Abrir menú' }).click();
    assert.match(await page.locator('nav').innerText(), /Macro\s+Fundamentales\s+Backtesting/);
    await page.getByText('Fundamentales', { exact: true }).click();
    failing = true;
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await waitDone();
    assert.match(await card('AAPL').innerText(), /Datos anteriores/);
    assert.match(await card('AAPL').innerText(), /28,30/);
    failing = false;
    closed = true;
    await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
    await waitDone();
    assert.equal(await card('AAPL').count(), 0, 'closed buys disappear on refresh');
    await page.evaluate(() => localStorage.setItem('st_account_type', 'compartida'));
    await page.reload();
    await waitDone();
    assert.equal(await page.getByRole('article').count(), 0, 'selected shared account never shows own account positions');
    assert.match(await page.locator('main').innerText(), /Cartera compartida/);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ result: 'OK', checked: ['active buys only', 'deduplication', 'ETF exclusions', 'six metrics', 'help', 'details', 'menu order', 'desktop/mobile layout', 'shared cache navigation', 'stale data on outage', 'closed position refresh'], screenshots: [path.join(os.tmpdir(), 'chiappital-fundamentals-desktop.png'), path.join(os.tmpdir(), 'chiappital-fundamentals-mobile.png')] }));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
