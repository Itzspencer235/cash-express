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

## Transfers (agents)

Agents log in at `/#admin` (Supabase Auth; access controlled by the `staff` table, roles `owner` and `agent`).

- **Nouveau**: record a deposit in either direction (Tchad → Rwanda or Rwanda → Tchad). The database computes the fee and amount received and generates a unique code `CX-XXXXX`. One tap opens WhatsApp with the code for the recipient and a receipt for the sender.
- **Payer**: look up a code, tick that the recipient's ID was checked, mark as paid. A code can never be paid twice.
- **Tableau de bord**: today's totals and fees, cash expected in Chad and Rwanda, amounts still to pay out, searchable list. Updates live.
- **Agents** (owner only): add, deactivate or reactivate agents. Owner can also cancel an unpaid transfer and record cash added or taken out.

Customers check a transfer at `/#suivi` with their phone number **and** the code; 5 wrong tries per number lock it for an hour.

## Agent app (/agent/)
`agent/index.html` is generated from `index.html` by `build-agent.sh` (run automatically by Netlify via `netlify.toml`). It gives /agent/ its own manifest, title and iPhone name so it installs as "Agents CX". After editing `index.html`, run `sh build-agent.sh` and commit both files.
