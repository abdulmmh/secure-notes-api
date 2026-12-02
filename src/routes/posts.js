import { Router } from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Post from '../models/Post.js';
import { protect } from '../middleware/auth.js';

const router = Router();
router.use(protect);

const getPaging = (req) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
};

router.get('/user/:userId', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.userId)) {
      return res.status(400).json({ message: 'Invalid id' });
    }
    const { page, limit, skip } = getPaging(req);

    const [result] = await User.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(req.params.userId) } },
      {
        $lookup: {
          from: 'posts',
          let: { uid: '$_id' },
          pipeline: [
            { $match: { $expr: { $eq: ['$author', '$$uid'] } } },
            { $sort: { createdAt: -1 } },
            { $skip: skip },
            { $limit: limit + 1 },
          ],
          as: 'posts',
        },
      },
      { $project: { name: 1, posts: 1 } },
    ]);

    if (!result) return res.status(404).json({ message: 'User not found' });

    const hasMore = result.posts.length > limit;
    res.json({
      user: { _id: result._id, name: result.name },
      posts: result.posts.slice(0, limit),
      page,
      limit,
      hasMore,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/', async (req, res) => {
  try {
    const { title, body } = req.body || {};
    if (!title) return res.status(400).json({ message: 'title is required' });
    const post = await Post.create({ title, body, author: req.user._id });
    res.status(201).json(post);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.put('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid id' });
    }
    const { title, body } = req.body || {};
    const post = await Post.findOneAndUpdate(
      { _id: req.params.id, author: req.user._id },
      { title, body },
      { new: true, runValidators: true }
    );
    if (!post) return res.status(404).json({ message: 'Post not found' });
    res.json(post);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid id' });
    }
    const post = await Post.findOneAndDelete({ _id: req.params.id, author: req.user._id });
    if (!post) return res.status(404).json({ message: 'Post not found' });
    res.json({ message: 'Post deleted' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
});

export default router;