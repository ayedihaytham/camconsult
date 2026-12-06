---
name: camconsult-data-density
description: Presentation rules for accounting data in CamConsult — amounts, dense tables, KPIs, statuses and forms. Use for any screen that shows figures, client-file lists, journal entries, invoices or financial statements.
---

# CamConsult: accounting data, density and legibility

UI copy stays in French (see `AGENTS.md`); this guide is in English only.

## Amounts
- Tabular figures (`font-variant-numeric: tabular-nums`) and right alignment.
- French format (non-breaking space for thousands, comma as decimal separator) and an explicit currency (TND by default unless the data says otherwise). Use `Intl.NumberFormat` (in this repo: the `src/lib/amount.ts` helpers), never hand-rolled formatting.
- Debit/credit and negative values: use a sign or parentheses consistently across the whole app; never rely on colour alone.
- Totals and subtotals are visually distinct (rule line, weight), not wrapped in extra cards.

## Tables
- Dense by default, with a density setting (comfortable / compact).
- Sticky headers, thin separators, hoverable rows, clear selection, visible sort and filters.
- Numeric columns right-aligned, text left-aligned, dates as `dd/mm/yyyy`.
- Pagination or virtualised scrolling for large volumes; the loading state keeps the table's shape (skeleton).
- Row actions are grouped and never revealed on hover only (keyboard and touch accessibility).
- In this repo, reuse `src/components/common/DataTable.tsx` and the ledger table primitives; do not add another generic table abstraction.

## Indicators (KPIs)
- One indicator = one figure, its label, its reference ("77 % of active files"), one action. No decoration.
- Avoid grids of identical cards: vary the scale by importance (one dominant indicator, the others quieter).
- State colours (late, to review, rejected, up to date) come from the tokens, with a label or icon in addition to the colour.

## Statuses and deadlines
- Consistent French business vocabulary (e.g. « Transmis au cabinet », « Validé », « En retard de transmission »).
- An overdue deadline shows the gap in days, not just a colour.

## Forms
- Visible labels, short help text, plain-language errors next to the field, visible focus.
- Fast keyboard entry; explicit save with visual feedback.
- Destructive actions: precise confirmation (what, how many items).

## States
For every data view: loading, empty (with a useful action), error (with retry), offline where relevant. Same level of care as the normal state.

## Final check
No misaligned amount, no colour carrying meaning on its own, tables tested with 0, 1 and 500 rows, long text and negative values.
