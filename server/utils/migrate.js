const db = require('../config/db');
const academicCalendar2026II = require('./academicCalendar2026II.json');

async function migrate() {
  console.log('Starting database migration...');
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const checkColumn = async (tableName, columnName) => {
      const res = await client.query(
        `SELECT 1 FROM information_schema.columns 
         WHERE table_name = $1 AND column_name = $2`,
        [tableName, columnName]
      );
      return res.rowCount > 0;
    };

    // Rename event_date to from_date if event_date exists
    if (await checkColumn('events', 'event_date')) {
      console.log('Renaming event_date to from_date...');
      await client.query('ALTER TABLE events RENAME COLUMN event_date TO from_date');
    }

    // Rename organizer to coordinator_name if organizer exists
    if (await checkColumn('events', 'organizer')) {
      console.log('Renaming organizer to coordinator_name...');
      await client.query('ALTER TABLE events RENAME COLUMN organizer TO coordinator_name');
    }

    // Rename image to poster if image exists
    if (await checkColumn('events', 'image')) {
      console.log('Renaming image to poster...');
      await client.query('ALTER TABLE events RENAME COLUMN image TO poster');
    }

    // Add employee_id
    if (!(await checkColumn('events', 'employee_id'))) {
      console.log('Adding employee_id column...');
      await client.query("ALTER TABLE events ADD COLUMN employee_id VARCHAR(120) NOT NULL DEFAULT 'VU2021001'");
    }

    // Add event_type
    if (!(await checkColumn('events', 'event_type'))) {
      console.log('Adding event_type column...');
      await client.query('ALTER TABLE events ADD COLUMN event_type VARCHAR(120)');
    }

    // Add academic_year
    if (!(await checkColumn('events', 'academic_year'))) {
      console.log('Adding academic_year column...');
      await client.query("ALTER TABLE events ADD COLUMN academic_year VARCHAR(30) NOT NULL DEFAULT '2023-2024'");
    }

    // Add to_date
    if (!(await checkColumn('events', 'to_date'))) {
      console.log('Adding to_date column...');
      await client.query('ALTER TABLE events ADD COLUMN to_date DATE');
    }

    // Add budget
    if (!(await checkColumn('events', 'budget'))) {
      console.log('Adding budget column...');
      await client.query('ALTER TABLE events ADD COLUMN budget NUMERIC(12,2)');
    }

    // Add outcome
    if (!(await checkColumn('events', 'outcome'))) {
      console.log('Adding outcome column...');
      await client.query('ALTER TABLE events ADD COLUMN outcome TEXT');
    }

    // Add one_page_report
    if (!(await checkColumn('events', 'one_page_report'))) {
      console.log('Adding one_page_report column...');
      await client.query('ALTER TABLE events ADD COLUMN one_page_report TEXT');
    }

    // Add winners_list
    if (!(await checkColumn('events', 'winners_list'))) {
      console.log('Adding winners_list column...');
      await client.query('ALTER TABLE events ADD COLUMN winners_list TEXT');
    }

    // Add sample_certificate
    if (!(await checkColumn('events', 'sample_certificate'))) {
      console.log('Adding sample_certificate column...');
      await client.query('ALTER TABLE events ADD COLUMN sample_certificate TEXT');
    }

    // Add budget_report
    if (!(await checkColumn('events', 'budget_report'))) {
      console.log('Adding budget_report column...');
      await client.query('ALTER TABLE events ADD COLUMN budget_report TEXT');
    }

    // Add calendar_events table and sync existing events if missing
    await client.query(`
      CREATE TABLE IF NOT EXISTS calendar_events (
        id SERIAL PRIMARY KEY,
        source_event_id INTEGER UNIQUE REFERENCES events(id) ON DELETE CASCADE,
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
    await client.query('ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS source_event_id INTEGER UNIQUE REFERENCES events(id) ON DELETE CASCADE');
    await client.query('ALTER TABLE calendar_events ADD COLUMN IF NOT EXISTS one_page_report TEXT');
    await client.query('ALTER TABLE events ADD COLUMN IF NOT EXISTS calendar_synced BOOLEAN NOT NULL DEFAULT FALSE');
    await client.query(`
      INSERT INTO calendar_events (
        source_event_id, event_name, event_type, from_date, to_date, venue, coordinator_name, description, status
      )
      SELECT
        e.id, e.event_name, e.event_type, e.from_date, e.to_date, e.venue, e.coordinator_name, e.description, 'scheduled'
      FROM events e
      WHERE COALESCE(e.calendar_synced, FALSE) = FALSE
      ON CONFLICT (source_event_id) DO NOTHING
    `);
    await client.query('UPDATE events SET calendar_synced = TRUE WHERE COALESCE(calendar_synced, FALSE) = FALSE');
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

    // Re-index publications serial_no to be fully sequential starting from 1
    console.log('Re-indexing existing publications serial numbers sequentially...');
    await client.query(`
      WITH numbered_pubs AS (
        SELECT id, ROW_NUMBER() OVER (ORDER BY created_at ASC, id ASC) as rn
        FROM publications
      )
      UPDATE publications p
      SET serial_no = np.rn
      FROM numbered_pubs np
      WHERE p.id = np.id
    `);

    await client.query('COMMIT');
    console.log('Migration completed successfully!');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', error);
  } finally {
    client.release();
    await db.pool.end();
  }
}

migrate();
