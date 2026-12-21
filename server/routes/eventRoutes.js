const router = require('express').Router();
const controller = require('../controllers/eventController');
const { eventUpload, validateEventFileSignatures } = require('../middleware/upload');
const { eventRules, handleValidation } = require('../middleware/validate');
const { requireAdmin, requireTaOrAdmin, requireEventCreator, requirePortalRead } = require('../middleware/auth');

router.get('/events', requirePortalRead, controller.list);
router.post('/events', requireEventCreator, eventUpload, validateEventFileSignatures, eventRules, handleValidation, controller.create);
router.put('/events/:id', requireTaOrAdmin, eventUpload, validateEventFileSignatures, eventRules, handleValidation, controller.update);
router.delete('/events/:id', requireAdmin, controller.remove);

module.exports = router;
