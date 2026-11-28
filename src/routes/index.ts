import { Router } from 'express';
import authRoutes from './auth.routes';
import loanRoutes from './loan.routes';
import userRoutes from './user.routes';
import environmentRoutes from './environment.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/loans', loanRoutes);
router.use('/users', userRoutes);
router.use('/environments', environmentRoutes);

export default router;
