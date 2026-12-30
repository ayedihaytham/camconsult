export interface PrintColumn<T> {
  header: string;
  value: (row: T) => string | number | null | undefined;
  align?: "left" | "right" | "center";
}

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Ouvre une fenêtre d'impression avec un tableau mis en page proprement
 * (en-tête cabinet, date, sous-titre) puis lance l'impression / export PDF.
 */
export function printTable<T>(opts: {
  title: string;
  subtitle?: string;
  columns: PrintColumn<T>[];
  rows: T[];
  /** Document d'une société : aucune marque du cabinet en tête. */
  sansMarque?: boolean;
  /** Logo de la société, en tête à droite. */
  logo?: string | null;
  /** La dernière ligne est un total : mise en bande, et non comptée dans les lignes. */
  total?: boolean;
  /** Fenêtre déjà ouverte pendant le clic (quand le document se prépare ensuite). */
  fenetre?: Window | null;
}): void {
  const { title, subtitle, columns, rows } = opts;
  const now = new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "long",
    timeStyle: "short",
  }).format(new Date());

  const thead = columns
    .map(
      (c) =>
        `<th style="text-align:${c.align ?? "left"}">${esc(c.header)}</th>`,
    )
    .join("");
  const tbody = rows
    .map(
      (row, i) =>
        (opts.total && i === rows.length - 1 ? '<tr class="total">' : "<tr>") +
        columns
          .map(
            (c) =>
              `<td${/^\d{2}\/\d{2}\/\d{4}$/.test(String(c.value(row))) ? ' class="date"' : ""} style="text-align:${c.align ?? "left"}">${esc(
                c.value(row),
              )}</td>`,
          )
          .join("") +
        "</tr>",
    )
    .join("");

  const origine = esc(window.location.origin);
  const nb = opts.total ? Math.max(0, rows.length - 1) : rows.length;
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<style>
  /* Maquette AR « Capsule claire » (26) : même charte que les PDF téléchargés. */
  @font-face { font-family: "Familjen Grotesk"; src: url("${origine}/fonts/pdf/familjen-grotesk-400.ttf"); font-weight: 400; }
  @font-face { font-family: "Familjen Grotesk"; src: url("${origine}/fonts/pdf/familjen-grotesk-700.ttf"); font-weight: 700; }
  @font-face { font-family: "Big Shoulders Display"; src: url("${origine}/fonts/pdf/big-shoulders-display-800.ttf"); font-weight: 800; }
  * { box-sizing: border-box; }
  body { font: 12px/1.5 "Familjen Grotesk", -apple-system, "Segoe UI", Roboto, Arial, sans-serif; font-variant-numeric: lining-nums tabular-nums; color: #1b2129; margin: 32px; }
  header { display: flex; align-items: center; gap: 18px; margin-bottom: 20px; }
  .capsule { display: flex; flex: 1; min-width: 0; align-items: center; gap: 12px; padding: 7px 18px 7px 7px; border: 1px solid #e4e7ec; border-radius: 99px; background: #f4f6f9; }
  .pastille { display: grid; flex: none; width: 44px; height: 44px; place-items: center; border-radius: 99px; background: #2f4fb8; color: #fff; }
  .brand { font: 800 19px/1 "Big Shoulders Display", sans-serif; color: #1b2129; white-space: nowrap; }
  h1 { margin: 0; font: 800 25px/1 "Big Shoulders Display", sans-serif; overflow-wrap: anywhere; }
  .meta { color: #5f6672; font-size: 11px; }
  .cadre { padding: 8px 8px 0; border: 1px solid #e4e7ec; border-radius: 16px; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 6px 8px; border-bottom: 1px solid #e4e7ec; vertical-align: top; }
  th { background: #f4f6f9; color: #5f6672; font-size: 10.5px; font-weight: 700; border-bottom: 0; }
  footer { margin-top: 18px; color: #5f6672; font-size: 10px; text-align: right; }
  .logo { flex: none; max-width: 180px; max-height: 56px; }
  /* Document d'une société : en-têtes et total en bleu clair, comme son PDF et son Excel. */
  .societe th { background: #eef2fb; color: #1d3486; }
  .societe tr.total td { background: #eef2fb; color: #1d3486; font-weight: 700; }
  .societe td.date { white-space: nowrap; }
  ${opts.sansMarque ? '@page { size: A4 landscape; margin: 14mm; @bottom-right { content: "Page " counter(page) " / " counter(pages); font: 9px sans-serif; color: #5f6672; } }' : "@page { margin: 16mm; }"}
  @media print { body { margin: 0; } th, tr.total td, .pastille, .capsule { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
</style></head><body class="${opts.sansMarque ? "societe" : ""}">
<header>
  <div class="capsule">
    <span class="pastille"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg></span>
    <div>
      <h1>${esc(title)}</h1>
      ${subtitle ? `<div class="meta">${esc(subtitle)}</div>` : ""}
      <div class="meta">Édité le ${esc(now)} — ${nb} ligne${nb > 1 ? "s" : ""}</div>
    </div>
  </div>
  ${opts.logo ? `<img class="logo" alt="" src="${esc(opts.logo)}">` : ""}
  ${opts.sansMarque ? "" : '<div class="brand">Cabinet Comptable</div>'}
</header>
<div class="cadre"><table><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table>
</div>
${opts.sansMarque ? "" : "<footer>Document généré automatiquement.</footer>\n"}<script>window.onload = function(){ window.print(); }</script>
</body></html>`;

  const w = opts.fenetre ?? window.open("", "_blank", "width=1000,height=700");
  if (!w) {
    // Popup bloqué : repli sur l'impression de la page courante
    window.print();
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}
