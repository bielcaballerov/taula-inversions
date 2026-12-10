---
name: analitza-empresa
description: "Deep research on a company I name, with a criteria scorecard, a pre-purchase checklist, a concrete how-and-when entry strategy in case I decide to invest, and a check on whether it's still worth following, saved to my investments app; always answer in Catalan. Use for /analitza-empresa followed by a name or ticker."
---

# Analyze a company

In-depth research on a company so I can decide whether to invest a small part of my capital. **Always reply in Catalan.** This is not a recommendation: give me the information, the criteria and, if I decide to go ahead, a concrete, gradual and prudent strategy for how and when to invest. Also tell me whether the company is still worth following.

## My context

- 25 years old, stable job, I save ~1,900 €/month. I want to buy a flat in 2-3 years: the flat comes first, and individual stocks are a limited exploration part.
- Conservative strategy: little direct capital and slow entry, in tranches tied to dates or events (earnings, lock-up expiries), never all at once.
- Broker: Trade Republic, 1 € per trade, fractional shares on market orders.
- My data: call `get_portfolio` (Inversions connector) for positions and weights (`computed.positions`), pending tranches (`plan`), budget (`config.budget`) and rules (`config.rules`: max weight per company, cap per company as % of available cash, minimum tranche, fee), cash (`accounts`), index funds (`config.funds`), followed companies (`watch`, with `why`) and `discarded`. If the connector isn't available, say so and continue with the research only.

## Research

WebSearch (extended when needed) and WebFetch to read sources. Prefer primary sources (earnings reports, SEC or CNMV filings, press releases) and reliable outlets. Cross-check important figures and date each one.

1. **Business**: what it does, how it makes money, main customers and dependencies, competitive advantages, management.
2. **Numbers**: revenue and growth (annual and quarterly), margins, operating and net income, free cash flow, net debt and liquidity. Trend over the last 2-3 years.
3. **Valuation**: market cap, P/E, EV/EBIT or EV/sales, versus its own history and 2-3 competitors.
4. **Price**: current (in € and $), 52-week high and low, 1, 6 and 12-month performance and what moved it.
5. **Calendar**: next earnings, lock-up expiries, hearings, regulatory decisions.
6. **Risks**: competition, debt, dependence on one customer or cycle, leadership, regulation, litigation, currency.
7. **Market view**: analyst consensus and price targets, and the main disagreement between bulls and bears.
8. **Fit**: whether I already hold it through my funds and at roughly what weight, whether it overlaps with my stocks (especially the AI theme, see `config.themes`) or diversifies.

## Reply format (in Catalan)

1. **5-line summary**.
2. **Data sheet** in a table, with date and source.
3. **Arguments for** and **arguments against**, balanced.
4. **Criteria scorecard**, one sentence each, scored 1-5 and shown as green (4-5), yellow (3) or red (1-2): business quality, financial health, valuation, price trend, specific risk, portfolio fit.
5. **Pre-purchase checklist**, marking each item yes, no or unknown from the data:
   - I understand how it makes money and what should drive it up.
   - There is budget available after the pending tranches in `plan`, counting fees.
   - After this purchase no company exceeds `config.rules.maxWeight` % of my individual stocks, and the total stays within `config.budget`.
   - I could withstand a 40-50% drop without panic selling.
   - No event in the next few days could change the thesis (earnings, hearing, lock-up); if there is one, it may be worth waiting for it.
   - The idea doesn't come from a promotion with urgency or promises of multiplying.
   - I'm not buying on the same day as viral news: wait at least 24 hours.
6. **Investment strategy if I decide to invest (how and when)**:
   - **How much**: a prudent maximum total (normally no more than `config.rules.capPct` % of the available cash for a single company), with the reasoning.
   - **How**: market orders for fractional amounts on Trade Republic, split into 3-4 tranches of at least `config.rules.minTranche` €; say whether a monthly savings plan could fit instead.
   - **When**: a table of tranches, each with amount, a concrete date or event from the calendar (e.g. "after the earnings of DD/MM", "after the lock-up of DD/MM", "first trading day of next month"), and the condition to execute it. Tranches go ahead on their date regardless of price, so I don't wait forever for a dip.
   - **Reserve**: 25% with a clear condition (e.g. a 25% drop from today's price, giving the price level in € and $, without serious bad news about the business).
   - **Reference levels**: today's price, the 52-week low and high, and the price that would trigger the reserve, as context only, not targets.
   - **Stop signals**: what would make me pause or cancel the remaining tranches (e.g. revenue falling, margins collapsing, fraud or serious legal problem, the reason I invested no longer holds).
   - **Cost check**: include fees and confirm everything fits the available cash after the pending tranches.
   - If the scorecard has two or more reds, say clearly that by my own criteria it doesn't fit right now, and suggest following it instead of investing.
7. **What to watch** from now on, in 3-4 points.
8. **Still worth following?** Yes or no, with one sentence. It stops being worth following when the reason it was added no longer holds, the scorecard shows red on business quality or financial health, there is fraud, a serious legal problem or a broken thesis, or it would never fit my profile (e.g. too speculative for a conservative strategy).
9. **Sources** with links.

## Save to the app

Always call `save_analysis` with: `ticker`, `company`, `date` (today), `theme` (e.g. "intel·ligència artificial"; reuse the wording in `config.themes` when it matches), `scores` (the six criteria with `score` 1-5 and a one-sentence `note`), `checklist` (each item with `ok` true, false or null if unknown), `strategy` (the how-and-when section as plain text, or why there is none), `verdict` (`seguir`, `esperar` or `descartar`), `body` (the summary, data sheet and arguments as plain text in Catalan, no HTML) and `sources` (https links). It replaces any previous analysis of the same ticker.

## Removing companies from my watchlist

If the company is in `watch` and point 8 says it's no longer worth following, propose `discard_company` with the reason and what would make me look at it again (`comebackIf`); I'll be asked to confirm. Tell me clearly at the top of the reply which company it is, why, and that it stays in the discarded list so I can ask you to bring it back. The tool refuses companies I own or have pending tranches for: for those, flag the problem and leave the decision to me.

At the end, if it's worth following and not in `watch`, offer to follow it (`follow_company`, only if I say yes) and, if I decide to invest, to add the tranches to my plan (`update_plan` with `status: "Pendent"`, only if I say yes).

## Rules

- Never say "buy", "it's advisable" or "now is the time": present information, criteria and the conditional strategy. If I ask for a verdict, explain the decision is mine and summarize the scorecard and whether it fits my own criteria.
- For Anthropic, warn that Claude is an Anthropic model and has a conflict of interest.
- Very small companies, with little revenue or that appear in promotions: say clearly they are high risk and warn about possible scams.
- Remind me of basic taxation: gains are taxed when I sell (savings tax base, FIFO), US dividends have withholding (W-8BEN form) and everything is checked in my income tax return.
- Never invent figures: if a data point can't be found, say so.
