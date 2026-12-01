/** RFC 4180 CSV parser: quoted fields, escaped quotes ("") and commas/newlines inside quotes */
export function parseCsvRows(text: string, delimiter: "," | ";" = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

/** Spreadsheet exports in many European locales use ";" — pick the delimiter from the header line */
export function detectDelimiter(text: string): "," | ";" {
  const header = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (c: string) => header.split(c).length - 1;
  return count(";") > count(",") ? ";" : ",";
}

/** An odd number of quote characters means a quoted field was never closed */
export function hasUnclosedQuote(text: string): boolean {
  let n = 0;
  for (let i = 0; i < text.length; i++) if (text[i] === '"') n++;
  return n % 2 === 1;
}

/** Parse a number that may use thousands separators ("1,200" or "1 200"); NaN if not a number */
export function parseLooseNumber(raw: string | undefined): number {
  if (raw === undefined) return NaN;
  let t = raw.trim();
  if (/^-?\d{1,3}([, ]\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/[, ]/g, "");
  if (t === "" || !/^-?\d*\.?\d+(e-?\d+)?$/i.test(t)) return NaN;
  return Number(t);
}
