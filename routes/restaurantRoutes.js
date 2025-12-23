const express = require('express');
const restaurantController = require('../controllers/restaurantController');

const router = express.Router();

router.get('/my-restaurants', restaurantController.getMyRestaurants);
router.post('/', restaurantController.createRestaurant);
router.get('/', restaurantController.getAllRestaurants);
router.get('/:id', restaurantController.getRestaurant);
router.put('/:id', restaurantController.updateRestaurant);
router.delete('/:id', restaurantController.deleteRestaurant);

module.exports = router;
