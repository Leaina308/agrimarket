const router = require('express').Router();
const ctrl = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');
const upload = require('../middleware/upload');

// Publiques
router.get('/', ctrl.list);

// Agriculteur (/mine doit être AVANT /:id)
router.get('/mine', authenticate, authorize('farmer'), ctrl.mine);

router.get('/:id', ctrl.getOne);

router.post('/', authenticate, authorize('farmer'), upload.single('image'), ctrl.create);
router.put('/:id', authenticate, authorize('farmer', 'admin'), upload.single('image'), ctrl.update);
router.patch('/:id/stock', authenticate, authorize('farmer'), ctrl.updateStock);
router.delete('/:id', authenticate, authorize('farmer', 'admin'), ctrl.remove);

module.exports = router;