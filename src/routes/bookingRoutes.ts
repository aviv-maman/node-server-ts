import { Router } from 'express';
import bookingController from '../controllers/bookingController.ts';
import { protect, restrictTo } from '../controllers/authController.ts';

const bookingRouter = Router();

bookingRouter.use(protect);

bookingRouter.get(
  '/checkout-session/:productId',
  bookingController.getCheckoutSession
);

bookingRouter.use(restrictTo('admin', 'lead-guide'));

bookingRouter
  .route('/')
  .get(bookingController.getAllBookings)
  .post(bookingController.createBooking);

bookingRouter
  .route('/:id')
  .get(bookingController.getBooking)
  .patch(bookingController.updateBooking)
  .delete(bookingController.deleteBooking);

export default bookingRouter;
