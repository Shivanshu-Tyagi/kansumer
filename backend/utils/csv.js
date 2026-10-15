/**
 * Minimal CSV writer for the export endpoints.
 *  - UTF-8 BOM so Excel reads ₹ / accented names correctly.
 *  - CRLF line endings and RFC 4180 quoting.
 *  - Spreadsheet-formula neutralising: a text cell starting with = + - @ (or a
 *    tab/CR) is prefixed with ' so a seller-typed title like =HYPERLINK(...)
 *    can't execute when an admin opens the file in Excel. Real numbers are
 *    written untouched, so negatives stay numeric.
 */
const cell = (value) => {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  let s = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const toCsv = (headers, rows) =>
  `﻿${[headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`;

const sendCsv = (res, baseName, headers, rows) => {
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${baseName}-${stamp}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(toCsv(headers, rows));
};

module.exports = { cell, toCsv, sendCsv };
