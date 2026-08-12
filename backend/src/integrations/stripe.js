// Stripe placeholder integration
export async function createPaymentIntent(amountCents) {
  // Placeholder: integrate with Stripe SDK in production.
  return { id: 'pi_mock_' + Date.now(), amount: amountCents, status: 'requires_payment_method' };
}

export async function capturePayment(id) {
  return { id, status: 'succeeded' };
}

export default { createPaymentIntent, capturePayment };
