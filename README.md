# Cash Express — Tchad ⇄ Rwanda

Landing page for the Cash Express money-transfer agency between Chad and Rwanda.

- Two-way fee calculator: type the amount to send or the amount to receive
- Fees from the agency's tariff sheet (25,000 – 1,000,000 FCFA)
- Official National Bank of Rwanda (BNR) rate, fetched live from the free Frankfurter API (`bnrrw` provider). BNR publishes EUR→RWF; FCFA is pegged at 1 EUR = 655.957 FCFA
- One-tap WhatsApp message with the full calculation
- French, English and Arabic (right-to-left)
- Banknote imagery with scroll animations

Static site: open `index.html`, or host the folder on GitHub Pages, Netlify or Vercel.
The agent can set a fallback rate at `#admin` (saved on that device only).
