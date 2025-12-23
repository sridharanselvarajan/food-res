const Restaurant = require('../models/Restaurant');
const MenuItem = require('../models/MenuItem');
const { AppError, asyncHandler } = require('../../../shared/utils/errorHandler');
const redisCache = require('../config/redis');

const CACHE_TTL = parseInt(process.env.CACHE_TTL) || 300; // 5 minutes

// Create restaurant
exports.createRestaurant = asyncHandler(async (req, res, next) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];

  if (userRole !== 'admin') {
    return next(new AppError('Only admins can create restaurants', 403));
  }

  // Generate random rating between 3.5 and 5.0
  const randomRating = (Math.random() * 1.5 + 3.5).toFixed(1);
  const randomTotalRatings = Math.floor(Math.random() * 200) + 50; // 50-250 ratings

  // Generate random restaurant image from Unsplash
  // Using random food/restaurant images with a seed for variety
  const imageTopics = ['restaurant', 'food', 'dining', 'cuisine', 'meal', 'dish'];
  const randomTopic = imageTopics[Math.floor(Math.random() * imageTopics.length)];
  const randomSeed = Math.floor(Math.random() * 1000);
  const randomImageUrl = `https://source.unsplash.com/800x600/?${randomTopic}&sig=${randomSeed}`;

  const restaurantData = {
    ...req.body,
    ownerId: userId,
    rating: parseFloat(randomRating),
    totalRatings: randomTotalRatings,
    // Only set image if not provided by user
    imageUrl: req.body.imageUrl || randomImageUrl
  };

  const restaurant = await Restaurant.create(restaurantData);

  // Invalidate cache
  await redisCache.delPattern('restaurants:*');

  res.status(201).json({
    status: 'success',
    data: {
      restaurant
    }
  });
});

// Get all restaurants with filters
exports.getAllRestaurants = asyncHandler(async (req, res, next) => {
  const { cuisine, minRating, search, page = 1, limit = 10 } = req.query;

  // Create cache key
  const cacheKey = `restaurants:${JSON.stringify(req.query)}`;

  // Try to get from cache
  const cachedData = await redisCache.get(cacheKey);
  if (cachedData) {
    return res.status(200).json({
      status: 'success',
      cached: true,
      ...cachedData
    });
  }

  // Build query
  const query = { isActive: true };

  if (cuisine) {
    query.cuisineTypes = { $in: [cuisine] };
  }

  if (minRating) {
    query.rating = { $gte: parseFloat(minRating) };
  }

  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { description: { $regex: search, $options: 'i' } }
    ];
  }

  const skip = (parseInt(page) - 1) * parseInt(limit);

  const restaurants = await Restaurant.find(query)
    .skip(skip)
    .limit(parseInt(limit))
    .sort({ rating: -1 });

  const total = await Restaurant.countDocuments(query);

  const result = {
    data: {
      restaurants,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    }
  };

  // Cache the result
  await redisCache.set(cacheKey, result, CACHE_TTL);

  res.status(200).json({
    status: 'success',
    cached: false,
    ...result
  });
});

// Get restaurant by ID
exports.getRestaurant = asyncHandler(async (req, res, next) => {
  const cacheKey = `restaurant:${req.params.id}`;

  // Try cache first
  const cachedData = await redisCache.get(cacheKey);
  if (cachedData) {
    return res.status(200).json({
      status: 'success',
      cached: true,
      data: cachedData
    });
  }

  const restaurant = await Restaurant.findById(req.params.id).populate('menuItems');

  if (!restaurant) {
    return next(new AppError('Restaurant not found', 404));
  }

  // Cache the result
  await redisCache.set(cacheKey, { restaurant }, CACHE_TTL);

  res.status(200).json({
    status: 'success',
    cached: false,
    data: {
      restaurant
    }
  });
});

// Update restaurant
exports.updateRestaurant = asyncHandler(async (req, res, next) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];

  const restaurant = await Restaurant.findById(req.params.id);

  if (!restaurant) {
    return next(new AppError('Restaurant not found', 404));
  }

  // Check ownership or admin role
  if (userRole !== 'admin' && restaurant.ownerId.toString() !== userId) {
    return next(new AppError('You do not have permission to update this restaurant', 403));
  }

  const updatedRestaurant = await Restaurant.findByIdAndUpdate(
    req.params.id,
    req.body,
    { new: true, runValidators: true }
  );

  // Invalidate cache
  await redisCache.del(`restaurant:${req.params.id}`);
  await redisCache.delPattern('restaurants:*');

  res.status(200).json({
    status: 'success',
    data: {
      restaurant: updatedRestaurant
    }
  });
});

// Delete restaurant
exports.deleteRestaurant = asyncHandler(async (req, res, next) => {
  const userId = req.headers['x-user-id'];
  const userRole = req.headers['x-user-role'];

  const restaurant = await Restaurant.findById(req.params.id);

  if (!restaurant) {
    return next(new AppError('Restaurant not found', 404));
  }

  if (userRole !== 'admin' && restaurant.ownerId.toString() !== userId) {
    return next(new AppError('You do not have permission to delete this restaurant', 403));
  }

  await Restaurant.findByIdAndDelete(req.params.id);
  await MenuItem.deleteMany({ restaurantId: req.params.id });

  // Invalidate cache
  await redisCache.del(`restaurant:${req.params.id}`);
  await redisCache.delPattern('restaurants:*');

  res.status(204).json({
    status: 'success',
    data: null
  });
});

// Get restaurants by owner
exports.getMyRestaurants = asyncHandler(async (req, res, next) => {
  const userId = req.headers['x-user-id'];

  const restaurants = await Restaurant.find({ ownerId: userId });

  res.status(200).json({
    status: 'success',
    data: {
      restaurants
    }
  });
});
