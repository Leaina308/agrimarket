const router = require('express').Router();
const ctrl = require('../controllers/paymentController');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate);

router.post('/', authorize('buyer'), ctrl.initiate);
router.post('/:id/simulate', authorize('buyer'), ctrl.simulate);
router.get('/order/:orderId', ctrl.byOrder);

module.exports = router;
