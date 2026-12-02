const db = require('../config/db');
const academicCalendar2026II = require('../utils/academicCalendar2026II.json');

let ensurePromise = null;

function ensureTable() {
  if (!ensurePromise) {
    ensurePromise = (async () => {
      const client = await db.pool.connect();
      try {
        await client.query('BEGIN');
        await client.query(`
          CREATE TABLE IF NOT EXISTS calendar_events (
            id SERIAL PRIMARY KEY,
            event_name TEXT NOT NULL,
            event_type VARCHAR(120),
            from_date DATE NOT NULL,
            to_date DATE,
            venue VARCHAR(220),
            coordinator_name VARCHAR(180),
            description TEXT,
            one_page_report TEXT,
            status VARCHAR(30) NOT NULL DEFAULT 'scheduled',
            created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        await client.query('ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS one_page_report TEXT');
        await client.query(`
          DO $$
          BEGIN
            IF to_regclass('public.events') IS NOT NULL THEN
              ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS source_event_id INTEGER UNIQUE REFERENCES events(id) ON DELETE CASCADE;
              ALTER TABLE events ADD COLUMN IF NOT EXISTS calendar_synced BOOLEAN NOT NULL DEFAULT FALSE;
              INSERT INTO calendar_events (
                source_event_id, event_name, event_type, from_date, to_date, venue, coordinator_name, description, status
              )
              SELECT
                e.id, e.event_name, e.event_type, e.from_date, e.to_date, e.venue, e.coordinator_name, e.description, 'scheduled'
              FROM events e
              WHERE COALESCE(e.calendar_synced, FALSE) = FALSE
              ON CONFLICT (source_event_id) DO NOTHING;
              UPDATE events e
              SET calendar_synced = TRUE
              WHERE COALESCE(e.calendar_synced, FALSE) = FALSE;

              -- Also link any unlinked calendar_events row matching an uploaded event by name + date
              UPDATE calendar_events ce
              SET source_event_id = e.id
              FROM events e
              WHERE ce.source_event_id IS NULL
                AND LOWER(ce.event_name) = LOWER(e.event_name)
                AND ce.from_date = e.from_date
                AND NOT EXISTS (
                  SELECT 1 FROM calendar_events existing_ce
                  WHERE existing_ce.source_event_id = e.id
                );
            END IF;
          END $$;
        `);
        await client.query('CREATE INDEX IF NOT EXISTS idx_calendar_events_from_date ON calendar_events(from_date)');
        await client.query(`
          CREATE TABLE IF NOT EXISTS calendar_seed_runs (
            seed_key VARCHAR(120) PRIMARY KEY,
            seeded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `);
        const seedCheck = await client.query(
          'SELECT 1 FROM calendar_seed_runs WHERE seed_key = $1',
          ['academic_calendar_2026_ii_sem'],
        );
        if (seedCheck.rowCount === 0 && academicCalendar2026II.length > 0) {
          await client.query(
            `INSERT INTO calendar_events (
              event_name, event_type, from_date, to_date, venue, coordinator_name, description, status
            )
            SELECT
              v.event_name,
              v.event_type,
              v.from_date,
              v.to_date,
              v.venue,
              v.coordinator_name,
              v.description,
              v.status
            FROM UNNEST(
              $1::text[],
              $2::varchar[],
              $3::date[],
              $4::date[],
              $5::varchar[],
              $6::varchar[],
              $7::text[],
              $8::varchar[]
            ) AS v(event_name, event_type, from_date, to_date, venue, coordinator_name, description, status)
            WHERE NOT EXISTS (
              SELECT 1 FROM calendar_events ce
              WHERE LOWER(ce.event_name) = LOWER(v.event_name) AND ce.from_date = v.from_date
            )`,
            [
              academicCalendar2026II.map((i) => i.event_name),
              academicCalendar2026II.map((i) => i.event_type || null),
              academicCalendar2026II.map((i) => i.from_date),
              academicCalendar2026II.map((i) => i.to_date || null),
              academicCalendar2026II.map((i) => i.venue || null),
              academicCalendar2026II.map((i) => i.coordinator_name || null),
              academicCalendar2026II.map((i) => i.description || null),
              academicCalendar2026II.map((i) => i.status || 'scheduled'),
            ],
          );
          await client.query(
            'INSERT INTO calendar_seed_runs (seed_key) VALUES ($1) ON CONFLICT DO NOTHING',
            ['academic_calendar_2026_ii_sem'],
          );
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    })().catch((err) => {
      ensurePromise = null;
      throw err;
    });
  }
  return ensurePromise;
}

const JOINED_SELECT = `
  SELECT
    ce.id,
    ce.source_event_id,
    ce.event_name,
    COALESCE(ce.event_type, e.event_type) AS event_type,
    TO_CHAR(ce.from_date, 'YYYY-MM-DD') AS from_date,
    TO_CHAR(ce.to_date, 'YYYY-MM-DD') AS to_date,
    COALESCE(ce.venue, e.venue) AS venue,
    COALESCE(ce.coordinator_name, e.coordinator_name) AS coordinator_name,
    COALESCE(ce.description, e.description) AS description,
    COALESCE(ce.one_page_report, e.one_page_report) AS one_page_report,
    ce.one_page_report AS calendar_one_page_report,
    e.employee_id,
    e.academic_year,
    e.budget,
    e.outcome,
    e.poster,
    e.winners_list,
    e.sample_certificate,
    e.budget_report,
    ce.status,
    ce.created_by,
    ce.created_at,
    ce.updated_at
  FROM calendar_events ce
  LEFT JOIN events e ON ce.source_event_id = e.id
`;

async function list({ month, year, status } = {}) {
  await ensureTable();
  const conditions = [];
  const values = [];

  if (month && /^\d{4}-\d{2}$/.test(month)) {
    values.push(month);
    conditions.push(`(TO_CHAR(ce.from_date, 'YYYY-MM') = $${values.length} OR (ce.to_date IS NOT NULL AND TO_CHAR(ce.from_date, 'YYYY-MM') <= $${values.length} AND TO_CHAR(ce.to_date, 'YYYY-MM') >= $${values.length}))`);
  } else if (year && /^\d{4}$/.test(String(year))) {
    values.push(Number(year));
    conditions.push(`(EXTRACT(YEAR FROM ce.from_date) = $${values.length} OR (ce.to_date IS NOT NULL AND EXTRACT(YEAR FROM ce.to_date) = $${values.length}))`);
  }

  if (status && ['scheduled', 'completed', 'not_conducted'].includes(status)) {
    values.push(status);
    conditions.push(`ce.status = $${values.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await db.query(
    `${JOINED_SELECT} ${where} ORDER BY ce.from_date ASC, ce.id ASC`,
    values,
  );
  return rows;
}

async function findById(id) {
  await ensureTable();
  const { rows } = await db.query(
    `${JOINED_SELECT} WHERE ce.id = $1`,
    [id],
  );
  return rows[0];
}

async function create(data) {
  await ensureTable();
  const { rows } = await db.query(
    `INSERT INTO calendar_events (
      event_name, event_type, from_date, to_date, venue, coordinator_name, description, one_page_report, status, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING id`,
    [
      data.event_name.trim(),
      data.event_type?.trim() || null,
      data.from_date,
      data.to_date || null,
      data.venue?.trim() || null,
      data.coordinator_name?.trim() || null,
      data.description?.trim() || null,
      data.one_page_report || null,
      data.status || 'scheduled',
      data.created_by || null,
    ],
  );
  return findById(rows[0].id);
}

async function insertMany(items, createdBy = null) {
  await ensureTable();
  const client = await db.pool.connect();
  const insertedIds = [];
  try {
    await client.query('BEGIN');
    for (const item of items) {
      const { rows } = await client.query(
        `INSERT INTO calendar_events (
          event_name, event_type, from_date, to_date, venue, coordinator_name, description, status, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id`,
        [
          item.event_name.trim(),
          item.event_type?.trim() || null,
          item.from_date,
          item.to_date || null,
          item.venue?.trim() || null,
          item.coordinator_name?.trim() || null,
          item.description?.trim() || null,
          item.status || 'scheduled',
          createdBy,
        ],
      );
      insertedIds.push(rows[0].id);
    }
    await client.query('COMMIT');
    if (insertedIds.length === 0) return [];
    const { rows } = await db.query(
      `${JOINED_SELECT} WHERE ce.id = ANY($1::int[]) ORDER BY ce.from_date ASC, ce.id ASC`,
      [insertedIds],
    );
    return rows;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function update(id, data) {
  await ensureTable();
  const { rows } = await db.query(
    `UPDATE calendar_events SET
      event_name = $1,
      event_type = $2,
      from_date = $3,
      to_date = $4,
      venue = $5,
      coordinator_name = $6,
      description = $7,
      status = $8,
      updated_at = NOW()
     WHERE id = $9
     RETURNING id`,
    [
      data.event_name.trim(),
      data.event_type?.trim() || null,
      data.from_date,
      data.to_date || null,
      data.venue?.trim() || null,
      data.coordinator_name?.trim() || null,
      data.description?.trim() || null,
      data.status || 'scheduled',
      id,
    ],
  );
  if (!rows[0]) return null;
  return findById(rows[0].id);
}

async function updateStatus(id, status) {
  await ensureTable();
  const { rows } = await db.query(
    `UPDATE calendar_events SET
      status = $1,
      updated_at = NOW()
     WHERE id = $2
     RETURNING id`,
    [status, id],
  );
  if (!rows[0]) return null;
  return findById(rows[0].id);
}

async function attachReport(id, filePath) {
  await ensureTable();
  const { rows } = await db.query(
    `UPDATE calendar_events SET
      one_page_report = $1,
      updated_at = NOW()
     WHERE id = $2
     RETURNING id`,
    [filePath, id],
  );
  if (!rows[0]) return null;
  return findById(rows[0].id);
}

async function remove(id) {
  await ensureTable();
  const { rowCount } = await db.query('DELETE FROM calendar_events WHERE id = $1', [id]);
  return rowCount > 0;
}

async function upsertFromEvent(eventRow, createdBy = null) {
  if (!eventRow || !eventRow.id) return null;
  await ensureTable();

  const cleanName = String(eventRow.event_name || '').trim();
  const cleanType = eventRow.event_type?.trim() || null;
  const cleanVenue = eventRow.venue?.trim() || null;
  const cleanCoord = eventRow.coordinator_name?.trim() || null;
  const cleanDesc = eventRow.description?.trim() || null;

  // 1. Check if already linked via source_event_id
  const linked = await db.query(
    'SELECT id FROM calendar_events WHERE source_event_id = $1',
    [eventRow.id],
  );
  if (linked.rowCount > 0) {
    await db.query(
      `UPDATE calendar_events SET
        event_name = $1,
        event_type = $2,
        from_date = $3,
        to_date = $4,
        venue = $5,
        coordinator_name = $6,
        description = $7,
        updated_at = NOW()
       WHERE id = $8`,
      [cleanName, cleanType, eventRow.from_date, eventRow.to_date || null, cleanVenue, cleanCoord, cleanDesc, linked.rows[0].id],
    );
    await db.query('UPDATE events SET calendar_synced = TRUE WHERE id = $1', [eventRow.id]);
    return findById(linked.rows[0].id);
  }

  // 2. Check if an unlinked calendar event exists with the same name & date
  const unlinked = await db.query(
    `SELECT id FROM calendar_events
     WHERE source_event_id IS NULL
       AND LOWER(event_name) = LOWER($1)
       AND from_date = $2::date
     LIMIT 1`,
    [cleanName, eventRow.from_date],
  );
  if (unlinked.rowCount > 0) {
    await db.query(
      `UPDATE calendar_events SET
        source_event_id = $1,
        event_type = COALESCE($2, event_type),
        to_date = COALESCE($3, to_date),
        venue = COALESCE($4, venue),
        coordinator_name = COALESCE($5, coordinator_name),
        description = COALESCE($6, description),
        updated_at = NOW()
       WHERE id = $7`,
      [eventRow.id, cleanType, eventRow.to_date || null, cleanVenue, cleanCoord, cleanDesc, unlinked.rows[0].id],
    );
    await db.query('UPDATE events SET calendar_synced = TRUE WHERE id = $1', [eventRow.id]);
    return findById(unlinked.rows[0].id);
  }

  // 3. Otherwise insert new calendar event linked to this event
  const { rows } = await db.query(
    `INSERT INTO calendar_events (
      source_event_id, event_name, event_type, from_date, to_date, venue, coordinator_name, description, status, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'scheduled', $9)
    RETURNING id`,
    [
      eventRow.id,
      cleanName,
      cleanType,
      eventRow.from_date,
      eventRow.to_date || null,
      cleanVenue,
      cleanCoord,
      cleanDesc,
      createdBy,
    ],
  );
  await db.query('UPDATE events SET calendar_synced = TRUE WHERE id = $1', [eventRow.id]);
  return findById(rows[0].id);
}

module.exports = {
  ensureTable,
  list,
  findById,
  create,
  insertMany,
  update,
  updateStatus,
  attachReport,
  remove,
  upsertFromEvent,
};
