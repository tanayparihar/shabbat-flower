/**
 * Service cards: a card button can open the booking calendar in a dialog.
 * See sections/service-cards.liquid.
 */
class ServiceCardsComponent extends HTMLElement {
  connectedCallback() {
    this.addEventListener('click', this.#onClick);
    document.addEventListener('click', this.#onPageClick);
    if (location.hash === this.#hash) this.#open();
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#onClick);
    document.removeEventListener('click', this.#onPageClick);
  }

  get #hash() {
    return `#${this.dataset.bookingHash || 'book-call'}`;
  }

  #open() {
    /** @type {HTMLDialogElement | null} */ (this.querySelector('[data-booking-dialog]'))?.showModal();
  }

  /** Links elsewhere on the page that point at the calendar open it instead of scrolling. @param {Event} event */
  #onPageClick = (event) => {
    if (!(event.target instanceof Element)) return;
    const link = event.target.closest('a[href]');
    if (link && link.getAttribute('href') === this.#hash) {
      event.preventDefault();
      this.#open();
    }
  };

  /** @param {Event} event */
  #onClick = (event) => {
    if (!(event.target instanceof Element)) return;

    const dialog = /** @type {HTMLDialogElement | null} */ (this.querySelector('[data-booking-dialog]'));
    if (!dialog) return;

    if (event.target.closest('[data-open-booking]')) {
      dialog.showModal();
    } else if (event.target.closest('[data-close-booking]') || event.target === dialog) {
      dialog.close();
    }
  };
}

if (!customElements.get('service-cards')) {
  customElements.define('service-cards', ServiceCardsComponent);
}
