const router = require('express').Router();
const ctrl = require('../controllers/deliveryController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

router.post('/', authorize('farmer', 'admin'), ctrl.create);
router.get('/mine', authorize('farmer'), ctrl.mine);                 // avant les routes à paramètre
router.get('/order/:orderId', ctrl.getByOrder);
router.patch('/:id', authorize('farmer', 'admin'), ctrl.update);

module.exports = router;