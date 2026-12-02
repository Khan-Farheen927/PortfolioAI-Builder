import { Router } from 'express';
import {
  getPlans,
  getSubscription,
  getPaymentHistory,
  startCheckout,
  verifyCheckoutPayment,
  recordPaymentFailure,
  cancelSubscription,
  billingWebhook,
} from '../controllers/subscriptionController.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

/** Public pricing & tier comparison. No session required. */
router.get('/plans', getPlans);

/** Current entitlements, usage & recent payments for the signed-in user. */
router.get('/', requireAuth, getSubscription);

/** Full payment & billing history for the signed-in user. */
router.get('/payments', requireAuth, getPaymentHistory);

/** Start a checkout (Razorpay Order/Subscription, hosted URL, or dev mode). */
router.post('/checkout', requireAuth, startCheckout);

/** Verify Razorpay checkout signature server-side & activate Premium. */
router.post('/verify', requireAuth, verifyCheckoutPayment);

/** Record cancelled/failed checkout attempts cleanly without changing plan. */
router.post('/payment-failed', requireAuth, recordPaymentFailure);

/** Cancel automatic renewal while preserving access until period end & keeping all user data. */
router.post('/cancel', requireAuth, cancelSubscription);

/** Signed billing / Razorpay webhook callback. */
router.post('/webhook', billingWebhook);
router.post('/razorpay/webhook', billingWebhook);

export default router;
