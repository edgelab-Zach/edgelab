# EdgeLab — Pullback Allocator

Position-sizing companion for the EdgeLab Pullback Indicator (TradingView).

When a buy alert fires from the indicator, this tool tells the user exactly how
much to deploy — exact dollar amount and share count — based on their total
capital, the stock's all-time high, and customizable tier rules.

## Stack

Pure static site. No framework, no build step.

- `index.html` — markup
- `style.css` — styling (single CSS variables theme)
- `app.js` — state + rendering (vanilla JS, persists to localStorage)
- `favicon.svg` — brand mark
- `og-image.png` — social-share preview (1200×630)
- `vercel.json` — deploy config (clean URLs + caching headers)

## Local development

Just open `index.html` in a browser. That's it. Or for a proper local server:

```bash
npx serve .
```

## Deploy to Vercel

Connected via GitHub — every `git push` to `main` auto-deploys.

```bash
git add .
git commit -m "your message"
git push
```

Vercel publishes the new version in ~20 seconds.

## Updating the S&P 500 Top 20

The top-20 list is hardcoded in `app.js` as `SP500_TOP20`. Weights move slowly
(NVDA / AAPL / MSFT / AMZN / GOOGL / META have been the top 6 for 18+ months),
so a manual quarterly update is fine.

To update: visit https://www.slickcharts.com/sp500, copy the top 20 rows,
update the array. Each entry needs `rank`, `sym`, `name`, `weight`, `defaultATH`.

For automated updates, set up a Vercel serverless function under `api/top20.js`
that scrapes Slickcharts and serves JSON. Then change the `SP500_TOP20` const
in `app.js` to `let SP500_TOP20 = []` and fetch on page load.

## Customizing entry tiers

Default tiers (matching the indicator):

| Drop from ATH | % of stock capital deployed |
|---------------|-----------------------------|
| -10%          | 10%                         |
| -15%          | 15%                         |
| -20%          | 20%                         |
| -30%          | 25%                         |
| -40%          | 30%                         |

Users can customize per-stock via the "customize" link in each calculator slot.
