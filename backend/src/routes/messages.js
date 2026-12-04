const router = require('express').Router();
const ctrl = require('../controllers/messageController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/conversations', ctrl.conversations);
router.get('/unread-count', ctrl.unreadCount);
router.get('/with/:userId', ctrl.history);
router.post('/', ctrl.send);

module.exports = router;