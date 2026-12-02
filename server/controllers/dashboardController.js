const publications = require('../models/publicationModel');
const events = require('../models/eventModel');
const calendarEvents = require('../models/calendarEventModel');

async function dashboard(req, res, next) {
  try {
    const [publicationAnalytics, eventAnalytics, recentEvents, calendarEventsList] = await Promise.all([
      publications.analytics(),
      events.analytics(),
      events.recent(),
      calendarEvents.list(),
    ]);
    return res.json({
      ...publicationAnalytics,
      eventAnalytics,
      recentEvents,
      calendarEvents: calendarEventsList,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { dashboard };
