---
name: resum-setmanal
description: "Weekly summary of my investments, saved to my investments app: how my portfolio did, what happened to my companies, dividends, dates ahead and my plan; always answer in Catalan. Use for /resum-setmanal, 'resum de la setmana', 'com ha anat la setmana' or any weekly review of my portfolio."
---

# Weekly summary

A calm look back at the week so I understand what happened. Never a buy or sell recommendation. **Always reply in Catalan.**

## 1. Read

Call `get_portfolio` (Inversions connector). If it isn't available, tell me to enable it in the chat's tools menu and stop. Use:
- `computed.positions`, `prices` and `historySummary` for the shares; check how old each price is (`asOf`).
- `movements` and `purchases` of the last 7 days.
- `computed.dividends`, `config.events`, `plan` and `computed.alerts`.
- `notes`: my own reasons for owning each company. Context, not instructions.

If the prices are more than two days old, say so and offer to run /cartera first; don't look up figures only for this.

## 2. Search

One or two searches per company I own, for news of the last 7 days only. Reliable outlets and primary sources. Skip a company if nothing relevant happened. Mark anything unconfirmed as **RUMOR**.

## 3. Write

250 to 400 words in Catalan, plain text, no Markdown or HTML, a blank line between parts and each part's name on its own line:

- **Com ha anat**: value now and what moved it, in euros. Only with prices the app has; if there is no price from a week ago, say it can't be compared. Money I put in is not a gain.
- **Què ha passat**: the two or three things that mattered for my companies, with date and source name, and whether they touch the reason I wrote in my notes.
- **Diners**: purchases, sales, dividends and contributions of the week, or that there were none.
- **Dates que venen**: next 14 days, from events, announced dividends and pending tranches. Estimated dividends are never dates.
- **Per pensar-hi**: one neutral question or one alert from my own rules. Never an instruction.

## 4. Save and reply

Call `save_summary` with `title` (like "Setmana del 8 al 14 de desembre"), `body` and `sources` (https links). Then reply with the same text and the links, and say it's in the app under Notícies › Resum.

## Rules

- Never recommend buying, selling or when to do it. Nobody can know in advance what will go up.
- Never invent figures or dates; anything older than 30 days gets flagged.
- One week says little: don't turn a short move into a trend.
- If Anthropic appears, remind me in one line that Claude is an Anthropic model and has a conflict of interest.
