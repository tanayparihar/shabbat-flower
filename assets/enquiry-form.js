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

/**
 * Popup mode: a link to #form-id opens that form in its window instead of scrolling,
 * and a window showing a sent or failed message opens again after the page reloads.
 */
const openEnquiry = (dialog) => {
  if (dialog instanceof HTMLDialogElement && !dialog.open) dialog.showModal();
};

const dialogFor = (hash) => {
  const target = hash ? document.getElementById(hash.slice(1)) : null;
  return target instanceof HTMLDialogElement && target.hasAttribute('data-enquiry-dialog') ? target : null;
};

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element)) return;

  const close = event.target.closest('[data-close-enquiry]');
  if (close) {
    close.closest('dialog')?.close();
    return;
  }

  if (event.target instanceof HTMLDialogElement && event.target.hasAttribute('data-enquiry-dialog')) {
    event.target.close();
    return;
  }

  const link = event.target.closest('a[href^="#"]');
  const dialog = link ? dialogFor(link.getAttribute('href')) : null;
  if (dialog) {
    event.preventDefault();
    openEnquiry(dialog);
  }
});

const openOnLoad = () => {
  openEnquiry(dialogFor(location.hash));
  openEnquiry(document.querySelector('[data-enquiry-dialog]:has(.enquiry__status)'));
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', openOnLoad);
} else {
  openOnLoad();
}
