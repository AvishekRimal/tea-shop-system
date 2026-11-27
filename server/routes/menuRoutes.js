const express = require('express');
const router = express.Router();
const Menu = require('../models/Menu');
const { upload } = require('../config/cloudinary');
const protect = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/roleMiddleware');

// @route   GET /api/menu
// @desc    Get all menu items (Public)
router.get('/', async (req, res) => {
  try {
    const items = await Menu.find();
    res.json(items);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   POST /api/menu
// @desc    Add item (Admin Only)
router.post('/', protect, adminOnly, upload.single('image'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: 'Image upload failed' });

    const { name, description, price, category, estimatedCookingTime, itemType } = req.body;
    const normalizedType = itemType === 'Ready-Made' ? 'Ready-Made' : 'Kitchen';

    const newItem = new Menu({
      name,
      description,
      price,
      category,
      itemType: normalizedType,
      estimatedCookingTime: normalizedType === 'Ready-Made' ? 0 : (estimatedCookingTime || 5),
      image: req.file.path // Cloudinary URL
    });

    await newItem.save();
    res.status(201).json(newItem);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   PUT /api/menu/:id
// @desc    Update item (Admin Only) - Handles Image & Text
router.put('/:id', protect,adminOnly, upload.single('image'), async (req, res) => {
  try {
    const { name, description, price, category, estimatedCookingTime, itemType } = req.body;
    
    // Find the existing item
    let item = await Menu.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Menu item not found' });

    // Update fields
    item.name = name || item.name;
    item.description = description !== undefined ? description : item.description;
    item.price = price || item.price;
    item.category = category || item.category;
    if (itemType === 'Kitchen' || itemType === 'Ready-Made') {
      item.itemType = itemType;
    }
    item.estimatedCookingTime =
      item.itemType === 'Ready-Made'
        ? 0
        : (estimatedCookingTime !== undefined ? estimatedCookingTime : item.estimatedCookingTime);

    // Check if a NEW image was uploaded
    if (req.file) {
      item.image = req.file.path; // Update with new Cloudinary URL
    }

    const updatedItem = await item.save();
    res.json(updatedItem);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// @route   DELETE /api/menu/:id
// @desc    Delete item (Admin Only)
router.delete('/:id', protect,adminOnly, async (req, res) => {
  try {
    const item = await Menu.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });

    await Menu.findByIdAndDelete(req.params.id);
    res.json({ message: 'Menu item removed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;