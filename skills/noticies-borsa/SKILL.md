---
name: noticies-borsa
description: "Stock market news brief: the most impactful news on the companies I own, key dates of my buying plan, news on the companies I follow, companies worth following (saved to my investments app) and 10 news items to research; always answer in Catalan. Use for /noticies-borsa or my stock news brief."
---

# Stock market news

A news brief to help me understand and decide for myself, never a buy or sell recommendation. **Always reply in Catalan.**

## 1. Read

Call `get_portfolio` (Inversions connector). From it:
- `computed.positions`: the companies I own and their weight.
- `plan`: pending tranches with dates or conditions.
- `watch`: companies I follow but don't own.
- `discarded`: companies I stopped following; don't suggest them again unless their `comebackIf` has happened.
- `opportunities`: companies suggested in the last 30 days; don't repeat them.
- `config.events`: the calendar already saved.

If the connector isn't available, tell me to enable it in the chat's tools menu and stop. I also own index funds (MSCI World, Emerging Markets, Nasdaq 100, Small Caps): mention them only if news moves the broad market a lot.

## 2. Search

- News from the last 24-72 hours with WebSearch (standard; extended if results are thin). Run searches in parallel.
- My companies: earnings and guidance, executives, regulation, investigations and litigation, lock-up expiries, corporate deals, big price moves and why, hearings or events in the coming days.
- Companies I follow: the most relevant item, one line each, and whether anything could break the reason I follow them (`why`).
- 10 general items: specific companies of varied size (small, mid and large), above all outside AI, to see options to diversify.
- Primary sources (press releases, SEC, CNMV) and reliable outlets (Reuters, Bloomberg, CNBC, FT, WSJ, Expansión, Cinco Días). Cross-check important news with a second source.
- Mark anything unconfirmed as **RUMOR**. Never present as fact something only on social media or in one unreliable source.

## 3. Save to the app

Do this before replying, so the app's Notícies and Seguiment tabs match the brief.

1. `add_news` with every item from Parts 1, 3 and 4 below (max 50 per call): `date` (YYYY-MM-DD), `time` (HH:MM Catalan local time, if known), `ticker`, `company`, `scope` (`cartera` for my stocks, `seguiment` for followed companies, `mercat` for the rest), `title`, `summary` (one or two sentences), `impact` (`positiu`, `negatiu` or `incert`), `rumor` (true/false), `source`, `url` (https). For `mercat` items also `size`, `sector`, `why`, `risk`. Plain text in Catalan, no HTML or Markdown. Duplicates are skipped by the tool.
2. `add_opportunities` with the 3-5 companies of Part 3b: `date`, `company`, `ticker`, `size`, `sector`, `what`, `why`, `watchFor`, `risk`, `url` (https). Text in Catalan.
3. `set_events` with **all** dated events of the next 30 days for my stocks: the ones already in `config.events` that are still valid plus the new ones (`date`, `time` if known, `label` in Catalan, `ticker`). It replaces the next 30 days, so leaving one out deletes it. Write "no confirmada" in the label when a date isn't confirmed.
4. `cleanup` (defaults: news older than 14 days, opportunities older than 30 days). It deletes data, so you will be asked to confirm it.

Never call `follow_company` here: I follow companies from the app or by asking.

## 4. Reply (in Catalan)

**Header**: date and time of the brief, and whether the US market is open or closed.

**Part 1 · My stocks** (most to least affected): 1-3 most impactful items with date and source, and **possible impact** in one or two sentences (positive, negative or uncertain). If nothing relevant, one line.

**Part 2 · Calendar and plan**: events in the next 14 days affecting my stocks, with Catalan local time if known; pending tranches that can already be done or are approaching, and whether news affects a tranche's condition (e.g. the reserve).

**Part 3 · Companies I follow**: one line each. If news suggests one is no longer worth following (thesis broken, serious fraud or legal problem, business deteriorating), flag it and suggest /analitza-empresa to decide.

**Part 3b · Companies worth following (3-5)**: from today's news and the 10 items below, the 3-5 that best fit my profile to follow (not to buy). Favor solid businesses outside AI that would diversify my portfolio, with at least one mid-size company; avoid tiny or promoted stocks. For each: company and ticker, why follow it (one line), what to watch to decide later (a date or metric), and the main risk.

**Part 4 · 10 news items to research**: numbered list with company and ticker, size and sector, what happened (date and source), why it could be interesting and the main risk.

**End**: offer /analitza-empresa on any of them, say the news is in the app's Notícies tab and the suggestions in Seguiment (where I can follow them with one tap), say what `cleanup` deleted, and list sources with links.

## Rules

- Suggesting companies to follow is fine; never recommend buying, selling or when to do it, and never present any company as a safe bet. Nobody can know in advance what will go up.
- For Anthropic, remind me in one line that Claude is an Anthropic model and has a conflict of interest.
- Warn about scam or hype signals: promises of multiplying money, WhatsApp or Telegram groups, urgency, unverifiable past wins.
- If a news item is very viral, remind me it's worth waiting at least 24 hours before deciding anything.
- Never invent figures or dates. Keep it short: readable in about five minutes.
