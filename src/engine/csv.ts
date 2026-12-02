/**
 * RFC 4180 CSV parser: quoted fields, escaped quotes ("") and delimiters/newlines inside quotes.
 * A quote only starts a quoted field at the very beginning of a field, so a bare inch mark
 * inside a value (Frame 8x10") stays literal instead of swallowing the following rows.
 */
export type CsvDelimiter = "," | ";" | "\t";

export function parseCsvRowsDetailed(
  text: string,
  delimiter: CsvDelimiter = ","
): { rows: string[][]; unclosedQuote: boolean } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;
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
    } else if (ch === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
      fieldStarted = false;
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      field = "";
      fieldStarted = false;
    } else {
      if (ch !== " " && ch !== "\t") fieldStarted = true;
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return { rows, unclosedQuote: inQuotes };
}

export function parseCsvRows(text: string, delimiter: CsvDelimiter = ","): string[][] {
  return parseCsvRowsDetailed(text, delimiter).rows;
}

/**
 * Spreadsheet exports in many European locales use ";", and copy-paste from a spreadsheet gives
 * tab-separated text — pick the delimiter that occurs most in the header line.
 */
export function detectDelimiter(text: string): CsvDelimiter {
  const header = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (c: string) => header.split(c).length - 1;
  const tabs = count("\t");
  const semis = count(";");
  const commas = count(",");
  if (tabs > commas && tabs > semis) return "\t";
  return semis > commas ? ";" : ",";
}

/**
 * Normalise a header cell for matching: lower case, spaces/dashes to "_", and a trailing unit in
 * brackets folded into a suffix, so "Length (cm)" matches length_cm and "Weight [g]" weight_g.
 */
export function normalizeHeader(h: string): string {
  return h
    .trim()
    .toLowerCase()
    .replace(/\s*[([]\s*([a-z]+)\s*[)\]]\s*$/, "_$1")
    .replace(/[\s-]+/g, "_");
}

/** True when a quoted field is opened and never closed */
export function hasUnclosedQuote(text: string, delimiter: CsvDelimiter = ","): boolean {
  return parseCsvRowsDetailed(text, delimiter).unclosedQuote;
}

/**
 * Parse a number that may use thousands separators ("1,200" or "1 200"); NaN if not a number.
 * With `decimalComma` (";"-separated European exports) "12,5" means 12.5 and "1.200,5" 1200.5.
 */
export function parseLooseNumber(raw: string | undefined, decimalComma = false): number {
  if (raw === undefined) return NaN;
  let t = raw.trim();
  if (decimalComma) {
    if (/^-?\d{1,3}([. ]\d{3})+(,\d+)?$/.test(t)) t = t.replace(/[. ]/g, "");
    t = t.replace(",", ".");
  } else if (/^-?\d{1,3}([, ]\d{3})+(\.\d+)?$/.test(t)) {
    t = t.replace(/[, ]/g, "");
  }
  if (t === "" || !/^-?\d*\.?\d+(e-?\d+)?$/i.test(t)) return NaN;
  return Number(t);
}
