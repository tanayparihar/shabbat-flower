/**
 * An enquiry card. Stops the preferred date from being picked with less notice
 * than the card asks for (`data-lead-days`).
 */
class EnquiryForm extends HTMLElement {
  connectedCallback() {
    const input = this.querySelector('[data-enquiry-date]');
    if (!(input instanceof HTMLInputElement)) return;

    const earliest = new Date();
    earliest.setDate(earliest.getDate() + Number(this.dataset.leadDays || 0));

    // Local date as YYYY-MM-DD (toISOString would shift the day by time zone)
    const month = String(earliest.getMonth() + 1).padStart(2, '0');
    const day = String(earliest.getDate()).padStart(2, '0');
    input.min = `${earliest.getFullYear()}-${month}-${day}`;
  }
}

if (!customElements.get('enquiry-form')) {
  customElements.define('enquiry-form', EnquiryForm);
}
