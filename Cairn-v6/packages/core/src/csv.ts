/** RFC 4180 CSV parser: quotes, escaped quotes, CRLF, BOM, trailing newline. */
export function parseCsv(text: string): string[][] {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"') {
      quoted = true;
      i++;
      continue;
    }
    if (c === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }
    if (c === "\r") {
      i++;
      continue;
    }
    if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
      i++;
      continue;
    }
    field += c;
    i++;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  // drop trailing fully-empty rows
  return rows.filter((r, idx) => idx === 0 || r.some((c) => c.trim() !== ""));
}

export interface CsvTable {
  header: string[];
  rows: Record<string, string>[];
}

export function toTable(text: string): CsvTable {
  const raw = parseCsv(text);
  if (!raw.length) return { header: [], rows: [] };
  const header = raw[0].map((h) => h.trim());
  const rows = raw.slice(1).map((r) => {
    const o: Record<string, string> = {};
    header.forEach((h, i) => (o[h] = r[i] ?? ""));
    return o;
  });
  return { header, rows };
}
