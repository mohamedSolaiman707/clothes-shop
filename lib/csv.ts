// Phase 4: a small hand-rolled CSV parser for the product-import format.
// Supports the standard quoting rules the fixed template relies on:
// fields wrapped in double quotes, commas and newlines inside quoted
// fields, and "" as an escaped quote. Handles both LF and CRLF files and
// strips a UTF-8 BOM (Excel exports). No external dependency on purpose —
// the format is fixed and small.
//
// Returns rows of string cells; fully-empty trailing lines are dropped.

export function parseCsv(text: string): string[][] {
  const input = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      field = "";
      rows.push(row);
      row = [];
    } else if (ch === "\r") {
      // Part of a CRLF pair — the \n that follows ends the row.
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter(
    (r) => !(r.length === 1 && r[0].trim() === "")
  );
}
