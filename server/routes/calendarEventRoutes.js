const router = require('express').Router();
const controller = require('../controllers/calendarEventController');
const { excelUpload, eventUpload, validateEventFileSignatures } = require('../middleware/upload');
const { calendarEventRules, calendarStatusRules, handleValidation } = require('../middleware/validate');
const { requireAdmin, requireEventCreator } = require('../middleware/auth');

router.get('/calendar-events', controller.list);
router.get('/calendar-events/:id/report-preview', controller.previewReport);
router.get('/calendar-events/:id/report-file', controller.serveReportFile);
router.post('/calendar-events', requireEventCreator, calendarEventRules, handleValidation, controller.create);
router.post('/calendar-events/upload', requireAdmin, excelUpload.single('file'), controller.uploadExcel);
router.put('/calendar-events/:id', requireAdmin, calendarEventRules, handleValidation, controller.update);
router.patch('/calendar-events/:id/status', requireAdmin, calendarStatusRules, handleValidation, controller.updateStatus);
router.post('/calendar-events/:id/report', requireAdmin, eventUpload, validateEventFileSignatures, controller.attachReport);
router.delete('/calendar-events/:id', requireAdmin, controller.remove);

module.exports = router;
