const router = require('express').Router();
const controller = require('../controllers/publicationController');
const { excelUpload } = require('../middleware/upload');
const { publicationRules, handleValidation } = require('../middleware/validate');
const { requireAdmin, requireTaOrAdmin, requirePortalRead, requireEventCreator } = require('../middleware/auth');

router.get('/publications', requirePortalRead, controller.list);
router.post('/publications', requireTaOrAdmin, publicationRules, handleValidation, controller.create);
router.put('/publications/:id', requireTaOrAdmin, publicationRules, handleValidation, controller.update);
router.delete('/publications/:id', requireAdmin, controller.remove);
router.post('/upload-excel', requireEventCreator, excelUpload.single('file'), controller.uploadExcel);

module.exports = router;
