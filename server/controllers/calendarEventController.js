const fs = require('fs');
const path = require('path');
const calendarEvents = require('../models/calendarEventModel');
const { parseCalendarExcel } = require('../utils/calendarExcelParser');
const { parseDocxBlocks } = require('../utils/docxPreview');
const { UPLOADS_DIR } = require('../middleware/upload');

function resolveReportFile(dbPath) {
  if (!dbPath || typeof dbPath !== 'string') return null;
  const filename = path.basename(dbPath);
  if (!filename) return null;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  const uploadsResolved = path.resolve(UPLOADS_DIR);
  if (!targetPath.startsWith(uploadsResolved + path.sep)) return null;
  if (!fs.existsSync(targetPath)) return null;
  return { targetPath, filename, ext: path.extname(filename).toLowerCase() };
}

function deleteCalendarReportFile(dbPath) {
  if (!dbPath || typeof dbPath !== 'string') return;
  const filename = path.basename(dbPath);
  if (!filename) return;
  const targetPath = path.resolve(UPLOADS_DIR, filename);
  const uploadsResolved = path.resolve(UPLOADS_DIR);
  if (!targetPath.startsWith(uploadsResolved)) return;
  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch (_) {}
}

async function list(req, res, next) {
  try {
    const rows = await calendarEvents.list({
      month: req.query.month,
      year: req.query.year,
      status: req.query.status,
    });
    return res.json(rows);
  } catch (error) {
    return next(error);
  }
}

async function create(req, res, next) {
  try {
    const { to_date, from_date } = req.body;
    if (to_date && to_date < from_date) {
      return res.status(422).json({
        message: 'Validation failed.',
        errors: [{ msg: 'To date cannot be earlier than From date.', path: 'to_date' }],
      });
    }

    const created = await calendarEvents.create({
      ...req.body,
      created_by: req.user?.id || null,
    });
    return res.status(201).json(created);
  } catch (error) {
    return next(error);
  }
}

async function uploadExcel(req, res, next) {
  if (!req.file) {
    return res.status(400).json({ message: 'Please attach an Excel or CSV file.' });
  }

  try {
    const { validRows, failedRows } = parseCalendarExcel(req.file.path);
    if (validRows.length === 0 && failedRows.length === 0) {
      return res.status(422).json({
        message: 'No valid event calendar columns found. Make sure the file has "Event Name" and "Date" (or "From Date") columns.',
      });
    }

    const insertedRows = validRows.length > 0
      ? await calendarEvents.insertMany(validRows, req.user?.id || null)
      : [];

    return res.status(201).json({
      insertedCount: insertedRows.length,
      insertedRows,
      failedRows,
    });
  } catch (error) {
    return next(error);
  } finally {
    try {
      if (req.file?.path && fs.existsSync(req.file.path)) {
        fs.unlinkSync(req.file.path);
      }
    } catch (_) {}
  }
}

async function update(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await calendarEvents.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }

    const { to_date, from_date } = req.body;
    if (to_date && to_date < from_date) {
      return res.status(422).json({
        message: 'Validation failed.',
        errors: [{ msg: 'To date cannot be earlier than From date.', path: 'to_date' }],
      });
    }

    const updated = await calendarEvents.update(id, req.body);
    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

async function updateStatus(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await calendarEvents.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }

    const updated = await calendarEvents.updateStatus(id, req.body.status);
    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

async function attachReport(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await calendarEvents.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }

    const file = req.files?.one_page_report?.[0];
    if (!file) {
      return res.status(422).json({ message: 'Please attach a report file (PDF, PNG, JPG, or DOCX).' });
    }

    const uploadPrefix = process.env.UPLOAD_URL_PATH || '/uploads';
    const filePath = `${uploadPrefix}/${file.filename}`;
    const updated = await calendarEvents.attachReport(id, filePath);

    if (existing.calendar_one_page_report) {
      deleteCalendarReportFile(existing.calendar_one_page_report);
    }

    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

async function remove(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await calendarEvents.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }
    const deleted = await calendarEvents.remove(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }
    if (existing.calendar_one_page_report) {
      deleteCalendarReportFile(existing.calendar_one_page_report);
    }
    return res.status(204).send();
  } catch (error) {
    return next(error);
  }
}

async function previewReport(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await calendarEvents.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }
    if (!existing.one_page_report) {
      return res.status(404).json({ message: 'No report uploaded for this event.' });
    }

    const resolved = resolveReportFile(existing.one_page_report);
    if (!resolved) {
      return res.status(404).json({ message: 'Uploaded report file not found on server.' });
    }

    const { targetPath, filename, ext } = resolved;
    if (ext === '.docx') {
      const blocks = parseDocxBlocks(targetPath);
      return res.json({ kind: 'docx', filename, blocks });
    }
    if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp'].includes(ext)) {
      return res.json({ kind: 'image', filename });
    }
    if (ext === '.pdf') {
      return res.json({ kind: 'pdf', filename });
    }

    return res.json({ kind: 'other', filename });
  } catch (error) {
    return next(error);
  }
}

async function serveReportFile(req, res, next) {
  try {
    const id = parseInt(req.params.id, 10);
    const existing = await calendarEvents.findById(id);
    if (!existing) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }
    if (!existing.one_page_report) {
      return res.status(404).json({ message: 'No report uploaded for this event.' });
    }

    const resolved = resolveReportFile(existing.one_page_report);
    if (!resolved) {
      return res.status(404).json({ message: 'Uploaded report file not found on server.' });
    }

    const { targetPath, filename, ext } = resolved;
    const mimeMap = {
      '.pdf': 'application/pdf',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.bmp': 'image/bmp',
      '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    return res.sendFile(targetPath);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  list,
  create,
  uploadExcel,
  update,
  updateStatus,
  attachReport,
  previewReport,
  serveReportFile,
  remove,
};
