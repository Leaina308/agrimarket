const router = require('express').Router();
const ctrl = require('../controllers/orderController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

router.post('/', authorize('buyer'), ctrl.create);
router.get('/mine', authorize('buyer'), ctrl.mine);
router.get('/received', authorize('farmer'), ctrl.received);
router.get('/:id', ctrl.getOne);
router.patch('/:id/status', authorize('farmer', 'admin'), ctrl.updateStatus);
router.patch('/:id/cancel', authorize('buyer'), ctrl.cancel);

module.exports = router;