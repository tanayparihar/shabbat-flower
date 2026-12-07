/**
 * "Is this a gift?" choice on the product page. See blocks/gift-options.liquid.
 * Fields are only part of the add to cart form while they apply.
 */
class GiftOptionsComponent extends HTMLElement {
  connectedCallback() {
    this.addEventListener('change', this.#update);
    this.#update();
  }

  disconnectedCallback() {
    this.removeEventListener('change', this.#update);
  }

  #update = () => {
    const isGift = this.querySelector('[data-gift="yes"]')?.matches(':checked') ?? false;
    const details = /** @type {HTMLFieldSetElement | null} */ (this.querySelector('[data-gift-details]'));
    const card = /** @type {HTMLInputElement | null} */ (this.querySelector('[data-card]:checked'));
    const property = /** @type {HTMLInputElement | null} */ (this.querySelector('[data-card-property]'));
    if (!details || !card || !property) return;

    details.disabled = !isGift;
    details.hidden = !isGift;

    const paid = card.dataset.card === 'paid';
    const variant = this.#selectedCard();
    const selects = /** @type {HTMLElement | null} */ (this.querySelector('[data-card-selects]'));
    const companion = /** @type {HTMLInputElement | null} */ (this.querySelector('[data-companion]'));

    if (selects) selects.hidden = !paid;
    if (companion) {
      companion.value = variant ? String(variant.id) : '';
      companion.disabled = !(paid && variant?.available);
    }

    const design = paid && variant && variant.title !== 'Default Title' ? ` (${variant.title})` : '';
    property.value = `${card.dataset.title}${design}`;

    if (variant) {
      const price = this.querySelector('[data-card-price]');
      const image = /** @type {HTMLImageElement | null} */ (this.querySelector('[data-card-image]'));
      if (price) price.textContent = variant.price;
      if (image && variant.image) {
        image.removeAttribute('srcset');
        image.src = variant.image;
      }
    }
  };

  /** @returns {{ id: number, title: string, options: string[], available: boolean, price: string, image: string | null } | undefined} */
  #selectedCard() {
    const data = this.querySelector('[data-card-variants]');
    if (!data) return undefined;

    const variants = JSON.parse(data.textContent || '[]');
    const chosen = Array.from(this.querySelectorAll('select[data-card-option]'), (select) =>
      /** @type {HTMLSelectElement} */ (select).value
    );

    if (!chosen.length) return variants[0];
    return variants.find((variant) => chosen.every((value, index) => variant.options[index] === value));
  }
}

if (!customElements.get('gift-options-component')) {
  customElements.define('gift-options-component', GiftOptionsComponent);
}
