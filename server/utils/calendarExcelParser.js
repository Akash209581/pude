const xlsx = require('xlsx');

const aliases = {
  event_name: ['Event Name', 'Event', 'Title', 'Event Title', 'Name of the Event', 'Program Name', 'event_name'],
  from_date: ['From Date', 'Event Date', 'Date', 'Start Date', 'from_date', 'event_date', 'date'],
  to_date: ['To Date', 'End Date', 'to_date', 'end_date'],
  event_type: ['Event Type', 'Type', 'Category', 'event_type', 'type'],
  venue: ['Venue', 'Location', 'Hall', 'venue'],
  coordinator_name: ['Coordinator', 'Coordinator Name', 'Faculty Coordinator', 'Organizer', 'coordinator_name'],
  description: ['Description', 'Details', 'Remarks', 'Notes', 'description'],
  status: ['Status', 'Event Status', 'status'],
};

function text(value) {
  return String(value ?? '').trim();
}

function pick(row, key) {
  const keys = Object.keys(row);
  for (const alias of aliases[key]) {
    const matched = keys.find((k) => k.trim().toLowerCase() === alias.toLowerCase());
    if (matched !== undefined && row[matched] !== '') {
      return row[matched];
    }
  }
  return undefined;
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function formatYMD(y, m, d) {
  if (!y || !m || !d) return null;
  if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

function parseExcelDate(value) {
  if (value === undefined || value === null || value === '') return null;

  if (typeof value === 'number') {
    const parsed = xlsx.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return formatYMD(parsed.y, parsed.m, parsed.d);
    }
    return null;
  }

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatYMD(value.getFullYear(), value.getMonth() + 1, value.getDate());
  }

  const raw = text(value);
  if (!raw) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let match = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (match) {
    return formatYMD(Number(match[1]), Number(match[2]), Number(match[3]));
  }

  // DD-MM-YYYY or DD/MM/YYYY
  match = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (match) {
    const first = Number(match[1]);
    const second = Number(match[2]);
    const year = Number(match[3]);
    // Prefer DD-MM-YYYY unless second > 12 (MM-DD-YYYY)
    if (second > 12 && first <= 12) {
      return formatYMD(year, first, second);
    }
    return formatYMD(year, second, first);
  }

  // Fallback native Date parse
  const d = new Date(raw);
  if (!Number.isNaN(d.getTime())) {
    return formatYMD(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  return null;
}

function normalizeStatus(value) {
  const raw = text(value).toLowerCase();
  if (!raw) return 'scheduled';
  if (raw.includes('not') || raw.includes('cancel') || raw === 'red') return 'not_conducted';
  if (raw.includes('complete') || raw.includes('done') || raw === 'green') return 'completed';
  return 'scheduled';
}

function findHeaderIndex(matrix) {
  return matrix.findIndex((row) => {
    const normalized = row.map((cell) => text(cell).toLowerCase());
    const hasEvent = aliases.event_name.some((a) => normalized.includes(a.toLowerCase()));
    const hasDate = aliases.from_date.some((a) => normalized.includes(a.toLowerCase()));
    return hasEvent && hasDate;
  });
}

function parseCalendarExcel(filePath) {
  const workbook = xlsx.readFile(filePath, { cellDates: false });
  const validRows = [];
  const failedRows = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const matrix = xlsx.utils.sheet_to_json(sheet, { header: 1, defval: '' });
    if (!matrix.length) continue;

    const headerIndex = findHeaderIndex(matrix);
    if (headerIndex === -1) continue;

    const headers = matrix[headerIndex].map((h) => text(h));
    const dataRows = matrix.slice(headerIndex + 1);

    dataRows.forEach((rawRow, idx) => {
      const rowNumber = headerIndex + idx + 2;
      const isEmpty = rawRow.every((cell) => text(cell) === '');
      if (isEmpty) return;

      const row = Object.fromEntries(headers.map((header, cellIndex) => [header, rawRow[cellIndex] ?? '']));
      const eventName = text(pick(row, 'event_name'));
      const fromDate = parseExcelDate(pick(row, 'from_date'));
      const rawToDate = pick(row, 'to_date');
      const toDate = rawToDate !== undefined && text(rawToDate) !== '' ? parseExcelDate(rawToDate) : null;

      if (!eventName) {
        failedRows.push({ sheetName, rowNumber, reason: 'Missing Event Name' });
        return;
      }
      if (!fromDate) {
        failedRows.push({ sheetName, rowNumber, event_name: eventName, reason: 'Invalid or missing Date (expected YYYY-MM-DD or DD-MM-YYYY)' });
        return;
      }
      if (rawToDate !== undefined && text(rawToDate) !== '' && !toDate) {
        failedRows.push({ sheetName, rowNumber, event_name: eventName, reason: 'Invalid To Date' });
        return;
      }
      if (toDate && toDate < fromDate) {
        failedRows.push({ sheetName, rowNumber, event_name: eventName, reason: 'To Date cannot be before From Date' });
        return;
      }

      validRows.push({
        event_name: eventName,
        from_date: fromDate,
        to_date: toDate,
        event_type: text(pick(row, 'event_type')) || null,
        venue: text(pick(row, 'venue')) || null,
        coordinator_name: text(pick(row, 'coordinator_name')) || null,
        description: text(pick(row, 'description')) || null,
        status: normalizeStatus(pick(row, 'status')),
      });
    });
  }

  return { validRows, failedRows };
}

module.exports = { parseCalendarExcel };
