import express from 'express';
const router = express.Router();
import { getArticles, getArticleById, createArticle } from '../controllers/blogController.js';
import { protect, doctorAdmin } from '../middleware/authMiddleware.js';

router.get('/', getArticles);
router.get('/:id', getArticleById);
router.post('/', protect, doctorAdmin, createArticle);

export default router;
