import { Router } from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Post from '../models/Post.js';
import { protect } from '../middleware/auth.js';

const router = Router();

const getPaging = (req) => {
  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);
  return { page, limit, skip: (page - 1) * limit };
};

// ---------- Public routes: posts are visible to everyone (no login needed) ----------

// Public feed: all posts, newest first (social-media style), paginated.
// Uses the posts { createdAt: -1 } index. Fetches limit + 1 to compute hasMore without a count query.
router.get('/', async (req, res) => {
  try {
    const { page, limit, skip } = getPaging(req);
    const posts = await Post.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit + 1)
      .populate('author', 'name')
      .lean();
    res.json({ data: posts.slice(0, limit), page, limit, hasMore: posts.length > limit });
  } catch (err) {
    console.error(err);
    throw err;
  }
});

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
    throw err;
  }
});

// ---------- Logged-in routes: only authenticated users can write posts ----------
router.use(protect);

router.post('/', async (req, res) => {
  try {
    const { title, body } = req.body || {};
    if (!title) return res.status(400).json({ message: 'title is required' });
    const post = await Post.create({ title, body, author: req.user._id });
    res.status(201).json(post);
  } catch (err) {
    console.error(err);
    throw err;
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
    throw err;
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
    throw err;
  }
});

export default router;