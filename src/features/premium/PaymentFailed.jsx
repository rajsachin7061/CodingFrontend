/* eslint-disable react/prop-types */
export default function PaymentFailed({ message, title, orderId }) {
  return (
    <div className="premium-notice premium-notice-error" role="alert">
      <strong>{title}</strong>
      <span>{message}</span>
      <a href={`mailto:support@codingsnipers.com?subject=${encodeURIComponent("Payment help for " + orderId)}`}>
        Contact support about order {orderId}
      </a>
    </div>
  );
}
