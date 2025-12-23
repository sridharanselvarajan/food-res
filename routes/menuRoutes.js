const express = require('express');
const menuController = require('../controllers/menuController');

const router = express.Router();

router.post('/:restaurantId/menu', menuController.createMenuItem);
router.get('/:restaurantId/menu', menuController.getMenuItems);
router.get('/menu/:itemId', menuController.getMenuItem);
router.put('/menu/:itemId', menuController.updateMenuItem);
router.delete('/menu/:itemId', menuController.deleteMenuItem);

module.exports = router;
