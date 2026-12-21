/**
 * Removes the Recharge subscription widget (frequency dropdown + "Subscription details")
 * from product pages. Subscriptions are sold through the Subscription builder, so the
 * product form must stay a one-time purchase.
 *
 * The widget is drawn by the Recharge script after the page loads, and a hidden widget
 * would still send its `selling_plan` field with the form, so the node is removed,
 * not hidden.
 */
const SELECTOR = '.rc-container-wrapper, .rc_container_wrapper';

const removeWidget = () => {
  document.querySelectorAll(SELECTOR).forEach((node) => node.remove());
};

removeWidget();
new MutationObserver(removeWidget).observe(document.body, { childList: true, subtree: true });
