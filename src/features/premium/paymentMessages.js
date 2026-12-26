export const waiting = {
  title: "Checking payment",
  message: "Wait for confirmation before paying again.",
};

export const historyLabels = {
  created: "Order open",
  authorized: "Awaiting confirmation",
  captured: "Payment confirmed",
  cancelled: "Order cancelled",
  failed: "Payment failed",
  refund_pending: "Refund pending",
  refunded: "Refunded",
};

// Only use final statuses from the server. A checkout callback describes one attempt.
export function paymentNotice(orderId, status, fallback = waiting) {
  switch (status) {
    case "captured":
      return { orderId, success: true, message: "Payment received. Your access is listed below." };
    case "failed":
      return { orderId, error: true, title: "Payment failed",
        message: "Razorpay reported that all attempts for this order failed. If money was deducted, contact support before paying again. Otherwise, you can retry from the plans below." };
    case "cancelled":
      return { orderId, title: "Order cancelled", message: "The unpaid order was closed." };
    case "refunded":
      return { orderId, title: "Refunded", message: "The payment for this order was refunded." };
    case "refund_pending":
      return { orderId, title: "Refund pending", message: "Your refund is being processed." };
    case "authorized":
      return { orderId, title: "Awaiting payment confirmation", message: "Your payment is authorized. Please do not pay again while confirmation is pending." };
    default:
      return { ...fallback, orderId };
  }
}

export function checkoutIssue(error) {
  if (error.status === 401) return { title: "Session expired", message: "Sign in again and check your orders before paying." };
  if (error.status === 429) return { title: "Please wait", message: "Too many requests. Check your order again in a few minutes." };
  switch (error.code) {
    case "COUPON_UNAVAILABLE":
      return { title: "Coupon no longer available", message: "Checkout stopped. Review the price or apply another coupon." };
    case "SDK_LOAD":
      return { title: "Checkout unavailable", message: "Secure checkout could not load. Check your connection and resume the order below." };
    case "QUOTE_CHANGED":
      return { title: "Plan details changed", message: "Review the updated price, access and validity before continuing." };
    case "ALREADY_OWNED":
      return { title: "Already active", message: "You already have access to this plan. See My premium access below." };
    case "PAYMENT_PENDING":
      return { title: "Existing order", message: "Check the existing order before starting another payment." };
    default:
      return { title: "Checkout unavailable", message: "We couldn’t start checkout. Check for an existing order below before trying again." };
  }
}
