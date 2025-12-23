const MenuItem = require('../models/MenuItem');
const Restaurant = require('../models/Restaurant');
const { AppError, asyncHandler } = require('../../../shared/utils/errorHandler');
const redisCache = require('../config/redis');

// Create menu item
exports.createMenuItem = asyncHandler(async (req, res, next) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];
  const { restaurantId } = req.params;

  const restaurant = await Restaurant.findById(restaurantId);

  if (!restaurant) {
    return next(new AppError('Restaurant not found', 404));
  }

  if (userRole !== 'admin' && restaurant.ownerId.toString() !== userId) {
    return next(new AppError('You do not have permission to add menu items', 403));
  }

  const menuItem = await MenuItem.create({
    ...req.body,
    restaurantId
  });

  // Invalidate cache
  await redisCache.del(`restaurant:${restaurantId}`);
  await redisCache.delPattern('restaurants:*');

  res.status(201).json({
    status: 'success',
    data: {
      menuItem
    }
  });
});

// Get menu items for a restaurant
exports.getMenuItems = asyncHandler(async (req, res, next) => {
  const { restaurantId } = req.params;
  const { category, available, vegetarian } = req.query;

  const query = { restaurantId };

  if (category) {
    query.category = category;
  }

  if (available !== undefined) {
    query.isAvailable = available === 'true';
  }

  if (vegetarian !== undefined) {
    query.isVegetarian = vegetarian === 'true';
  }

  const menuItems = await MenuItem.find(query).sort({ category: 1, name: 1 });

  res.status(200).json({
    status: 'success',
    data: {
      menuItems
    }
  });
});

// Get single menu item
exports.getMenuItem = asyncHandler(async (req, res, next) => {
  const menuItem = await MenuItem.findById(req.params.itemId);

  if (!menuItem) {
    return next(new AppError('Menu item not found', 404));
  }

  res.status(200).json({
    status: 'success',
    data: {
      menuItem
    }
  });
});

// Update menu item
exports.updateMenuItem = asyncHandler(async (req, res, next) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];
  const { itemId } = req.params;

  const menuItem = await MenuItem.findById(itemId);

  if (!menuItem) {
    return next(new AppError('Menu item not found', 404));
  }

  const restaurant = await Restaurant.findById(menuItem.restaurantId);

  if (userRole !== 'admin' && restaurant.ownerId.toString() !== userId) {
    return next(new AppError('You do not have permission to update this menu item', 403));
  }

  const updatedMenuItem = await MenuItem.findByIdAndUpdate(
    itemId,
    req.body,
    { new: true, runValidators: true }
  );

  // Invalidate cache
  await redisCache.del(`restaurant:${menuItem.restaurantId}`);
  await redisCache.delPattern('restaurants:*');

  res.status(200).json({
    status: 'success',
    data: {
      menuItem: updatedMenuItem
    }
  });
});

// Delete menu item
exports.deleteMenuItem = asyncHandler(async (req, res, next) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];
  const { itemId } = req.params;

  const menuItem = await MenuItem.findById(itemId);

  if (!menuItem) {
    return next(new AppError('Menu item not found', 404));
  }

  const restaurant = await Restaurant.findById(menuItem.restaurantId);

  if (userRole !== 'admin' && restaurant.ownerId.toString() !== userId) {
    return next(new AppError('You do not have permission to delete this menu item', 403));
  }

  await MenuItem.findByIdAndDelete(itemId);

  // Invalidate cache
  await redisCache.del(`restaurant:${menuItem.restaurantId}`);
  await redisCache.delPattern('restaurants:*');

  res.status(204).json({
    status: 'success',
    data: null
  });
});
