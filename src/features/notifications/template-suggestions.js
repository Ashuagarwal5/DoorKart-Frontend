/**
 * Starting wording for each event, so a new template is not written from a blank box. Each one
 * only uses variables that event allows (see the backend's notification events), and stays
 * inside the push limits. The admin can change every word before saving.
 */
export const TEMPLATE_SUGGESTIONS = {
  ORDER_PLACED: {
    title: 'Order {order_number} received',
    body: 'Hi {username}, thanks for your order of {product_summary}. Total {order_total} ({payment_method}). We will confirm it shortly.',
  },
  ORDER_CONFIRMED: {
    title: 'Order {order_number} confirmed',
    body: 'Good news {username}! {store_name} has confirmed your order and is getting it ready.',
  },
  ORDER_PACKED: {
    title: 'Your order is packed',
    body: 'Order {order_number} is packed and will be on its way soon.',
  },
  ORDER_OUT_FOR_DELIVERY: {
    title: 'Your order is on the way',
    body: 'Order {order_number} is out for delivery to {delivery_area}. Please keep {order_total} ready to pay on delivery.',
  },
  ORDER_DELIVERED: {
    title: 'Delivered: {order_number}',
    body: 'Your order of {product_summary} has been delivered. Thank you for shopping with {store_name}!',
  },
  ORDER_CANCELLED: {
    title: 'Order {order_number} cancelled',
    body: 'Your order {order_number} was cancelled by {cancelled_by}. The app has the details, or call {support_phone}.',
  },
  ORDER_DELIVERY_FAILED: {
    title: 'We could not deliver your order',
    body: 'We missed you today with order {order_number} ({status_note}). We will try again soon, or call {support_phone}.',
  },
  ORDER_DELIVERY_REOPENED: {
    title: 'Your order is on its way again',
    body: 'Order {order_number} was marked delivered by mistake. It is out for delivery again. Sorry for the confusion!',
  },
  PAYMENT_COLLECTED: {
    title: 'Payment received',
    body: 'We received {order_total} for order {order_number}. Thank you!',
  },
  PAYMENT_COLLECTION_UNDONE: {
    title: 'Payment update for {order_number}',
    body: 'Our records showed the cash for order {order_number} as collected by mistake. It is now marked pending. Questions? Call {support_phone}.',
  },
  REFUND_COMPLETED: {
    title: 'Refund of {refund_amount} paid',
    body: 'Your refund for order {order_number} has been paid. Reference: {refund_reference}.',
  },
  RETURN_REQUESTED: {
    title: 'Return request received',
    body: 'We have received return {return_id} for order {order_number} ({return_items}). We will review it and update you soon.',
  },
  RETURN_APPROVED: {
    title: 'Return approved',
    body: 'Return {return_id} for order {order_number} is approved. Refund: {refund_amount}.',
  },
  RETURN_PICKUP_SCHEDULED: {
    title: 'Pickup planned for your return',
    body: 'We will collect {return_items} on {pickup_date} {pickup_slot}. Please keep them ready with the packing. Return {return_id}.',
  },
  RETURN_PICKUP_FAILED: {
    title: 'We missed your return pickup',
    body: 'We could not collect {return_items} today. We will call you to plan another time, or call {support_phone}.',
  },
  RETURN_PICKED_UP: {
    title: 'Your return was picked up',
    body: 'We collected {return_items} for return {return_id}. Refund status: {refund_status}.',
  },
  RETURN_ITEMS_RECEIVED: {
    title: 'We received your return',
    body: 'We have received {return_items} for return {return_id}. We will complete it soon.',
  },
  RETURN_REJECTED: {
    title: 'Update on your return',
    body: 'Return {return_id} for order {order_number} could not be approved. {return_rejection_reason} Call {support_phone} if you need help.',
  },
  RETURN_COMPLETED: {
    title: 'Return completed',
    body: 'Return {return_id} for order {order_number} is complete. Thank you for your patience.',
  },
  REPLACEMENT_APPROVED: {
    title: 'Replacement {return_id} approved',
    body: 'We will replace {return_items} from order {order_number}. We will let you know when it is on the way.',
  },
  REPLACEMENT_WAITING_FOR_STOCK: {
    title: 'Your replacement is waiting for stock',
    body: 'We will replace {return_items} from order {order_number} as soon as it is back in stock.',
  },
  REPLACEMENT_ON_THE_WAY: {
    title: 'Your replacement is on the way',
    body: 'The replacement for {return_items} from order {order_number} is on its way. There is nothing to pay.',
  },
  REPLACEMENT_REFUND_OFFERED: {
    title: 'We can refund you {refund_amount} instead',
    body: 'We can refund {refund_amount} for {return_items} instead of the replacement. Tell us what you prefer: {support_phone}.',
  },
  REPLACEMENT_COMPLETED: {
    title: 'Your replacement is delivered',
    body: 'We have replaced {return_items} from order {order_number}. Thank you for your patience.',
  },
  REPLACEMENT_REJECTED: {
    title: 'About your replacement request',
    body: 'We could not replace {return_items} from order {order_number}. {return_rejection_reason} Call {support_phone} if you need help.',
  },
  ACCOUNT_REGISTERED: {
    title: 'Welcome to {store_name}',
    body: 'Hi {username}, your account is ready. Order from your phone and we will deliver to your door.',
  },
  ACCOUNT_GOOGLE_LINKED: {
    title: 'Google sign-in added',
    body: 'You can now sign in to {store_name} with Google. If this was not you, call {support_phone}.',
  },
  ACCOUNT_DETAILS_CHANGED: {
    title: 'Your details were updated',
    body: 'Hi {username}, your name or mobile number was changed in the {store_name} app. If this was not you, call {support_phone}.',
  },
  REVIEW_APPROVED: {
    title: 'Your review is live',
    body: 'Thanks {username}! Your {review_rating}-star review of {product_name} is now on the product page.',
  },
  REVIEW_REJECTED: {
    title: 'About your review',
    body: 'Your review "{review_title}" of {product_name} could not be published: {review_note}',
  },
  REVIEW_HIDDEN: {
    title: 'Your review is hidden',
    body: 'Your review of {product_name} was taken off the product page: {review_note}',
  },
  REVIEW_RESTORED: {
    title: 'Your review is back',
    body: 'Your review of {product_name} is visible on the product page again. Thank you!',
  },
  PRODUCT_BACK_IN_STOCK: {
    title: '{product_name} is back in stock',
    body: "You asked us to tell you when {product_name} was back, and it is. We can't reserve it for you.",
  },
};
