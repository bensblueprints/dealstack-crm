const Papa = require('papaparse');

// Strip a UTF-8 BOM if present, then parse with header row.
function parseCsv(buffer) {
  let text = buffer.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const result = Papa.parse(text, { header: true, skipEmptyLines: true, dynamicTyping: false });
  return result; // { data, errors, meta: { fields } }
}

// Build a CSV string from an array of row objects with the given column order.
// papaparse handles quote-escaping.
function toCsv(rows, columns) {
  return Papa.unparse({ fields: columns, data: rows.map((r) => columns.map((c) => (r[c] == null ? '' : r[c]))) });
}

module.exports = { parseCsv, toCsv };
