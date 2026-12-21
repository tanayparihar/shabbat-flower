/**
 * Subscription / gift builder. Builds the option steps from the product data printed
 * by snippets/subscription-plan-data.liquid, keeps the preview and summary in sync, and
 * adds the chosen variant, selling plan and line item properties to the cart.
 */
class SubscriptionBuilder extends HTMLElement {
  /** @type {Array<any>} */
  products = [];
  /** @type {Record<string, string>} */
  icons = {};
  /** @type {{ product: number, options: Record<string, string>, plan: string }} */
  state = { product: 0, options: {}, plan: '' };
  #galleryKey = '';
  #galleryIndex = 0;
  /** True while the ZIP checker reports an area we do not deliver to. */
  zipBlocked = false;
  /** False until the ZIP checker has confirmed a served ZIP (only used when the checker is required). */
  zipVerified = true;

  connectedCallback() {
    const data = this.querySelector('[data-builder-data]');
    if (!data) return;

    try {
      this.products = JSON.parse(data.textContent || '[]');
      this.icons = JSON.parse(this.querySelector('[data-size-icons]')?.textContent || '{}');
    } catch {
      return;
    }
    if (this.products.length === 0) return;

    this.presentationName = (this.dataset.presentationOption || 'Presentation').toLowerCase();
    this.sizeName = (this.dataset.sizeOption || 'Size').toLowerCase();

    this.addEventListener('change', this.#onChange);
    this.addEventListener('input', this.#onInput);
    this.querySelector('[data-add-to-cart]')?.addEventListener('click', () => this.#addToCart());

    this.#selectCollectionFromUrl();
    this.#render();
    if (this.dataset.textZipBlocked) {
      this.zipVerified = false;
      this.#watchZip();
    }
  }

  /**
   * The ZIP checker is a third-party widget, so we only read its result: its message
   * is painted red for an unserved ZIP and green for a served one. Adding to the cart
   * needs the green result.
   */
  #watchZip() {
    const zip = this.querySelector('.sb__zip');
    if (!zip) return;

    const check = () => {
      const message = zip.querySelector('#msg_Value');
      const color = message instanceof HTMLElement ? message.style.color.replace(/\s/g, '') : '';
      this.#syncZipProduct();
      const hasResult = message instanceof HTMLElement && !!message.textContent?.trim();
      const blocked = hasResult && color === 'rgb(255,0,0)';
      const verified = hasResult && color === 'rgb(0,128,0)';
      if (blocked === this.zipBlocked && verified === this.zipVerified) return;

      this.zipBlocked = blocked;
      this.zipVerified = verified;
      this.#render();
    };

    new MutationObserver(check).observe(zip, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['style'],
    });
    check();
  }

  /**
   * The checker app looks up delivery zones per product and reads the product id from its
   * input, which only exists on product pages. Here we hand it the product being built.
   */
  #syncZipProduct() {
    const id = this.product?.id;
    if (!id) return;
    for (const input of this.querySelectorAll('.sb__zip input.input-item')) {
      if (input.getAttribute('product_id') !== String(id)) input.setAttribute('product_id', String(id));
    }
  }

  /** A ZIP result belongs to one product, so a new collection needs a new check. */
  #resetZip() {
    const message = this.querySelector('.sb__zip #msg_Value');
    if (message instanceof HTMLElement) message.textContent = '';
    this.#syncZipProduct();
  }

  get product() {
    return this.products[this.state.product];
  }

  /** Pre-selects the collection named in the link, e.g. ?collection=lavan. */
  #selectCollectionFromUrl() {
    const handle = new URLSearchParams(window.location.search).get('collection');
    if (!handle) return;
    const radio = Array.from(this.querySelectorAll('input[name$="-collection"]')).find(
      (input) => input instanceof HTMLInputElement && input.dataset.handle === handle
    );
    if (!(radio instanceof HTMLInputElement)) return;
    radio.checked = true;
    this.state.product = Number(radio.value);
  }

  /** @param {Event} event */
  #onChange = (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.name.endsWith('-collection')) {
      this.state.product = Number(target.value);
      this.#resetZip();
      this.state.options = {};
      this.state.plan = '';
    } else if (target.dataset.option) {
      this.state.options[target.dataset.option] = target.value;
    } else if (target.name === 'frequency') {
      this.state.plan = target.value;
    }
    this.#render();

    // Rendering rebuilds the options: hand keyboard focus back to the chosen one
    for (const input of this.querySelectorAll('input[type="radio"]')) {
      if (input instanceof HTMLInputElement && input.name === target.name && input.value === target.value) {
        input.focus({ preventScroll: true });
      }
    }
  };

  /** @param {Event} event */
  #onInput = (event) => {
    if (event.target instanceof HTMLTextAreaElement && event.target.hasAttribute('data-message')) {
      const count = this.querySelector('[data-message-count]');
      if (count) count.textContent = `${event.target.value.length}/${this.dataset.messageMax}`;
    }
  };

  /** Option whose name matches `name`, or undefined */
  #option(name) {
    return this.product.options.find((option) => option.name.toLowerCase() === name);
  }

  #findVariant() {
    const product = this.product;
    return product.variants.find((variant) =>
      product.options.every((option, index) => variant.options[index] === this.state.options[option.name])
    );
  }

  /** Keep each selection valid for the current product */
  #normalise() {
    const product = this.product;
    for (const option of product.options) {
      if (!option.values.includes(this.state.options[option.name])) {
        // Prefer the first value that has an available variant
        const available = option.values.find((value) =>
          product.variants.some((variant) => variant.available && variant.options.includes(value))
        );
        this.state.options[option.name] = available || option.values[0];
      }
    }
    if (!product.plans.some((plan) => String(plan.id) === this.state.plan)) {
      this.state.plan = product.plans[0] ? String(product.plans[0].id) : '';
    }
  }

  /**
   * Shows the variant's photos from its gallery metafield: the chosen one large, the rest as
   * thumbnails. Falls back to the variant image, then the product image.
   */
  #renderPreview(product, variant) {
    const gallery = variant?.gallery || [];
    const key = `${product.id}|${variant?.id}|${gallery.join(',')}`;
    if (key !== this.#galleryKey) {
      this.#galleryKey = key;
      this.#galleryIndex = 0;
    }

    const image = gallery[this.#galleryIndex] || variant?.image || product.image || product.cardImage;
    const preview = this.querySelector('[data-preview-image]');
    if (preview instanceof HTMLImageElement && image && preview.src !== image) {
      preview.src = image;
      preview.alt = product.title;
    }

    const thumbs = this.querySelector('[data-preview-thumbs]');
    if (!(thumbs instanceof HTMLElement)) return;
    thumbs.hidden = gallery.length < 2;
    if (gallery.length < 2) {
      thumbs.replaceChildren();
      return;
    }

    if (thumbs.dataset.key !== key) {
      thumbs.dataset.key = key;
      thumbs.replaceChildren(
        ...gallery.map((url, index) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'sb__thumb';
          button.dataset.index = String(index);
          const img = document.createElement('img');
          img.src = url;
          img.alt = '';
          img.loading = 'lazy';
          button.append(img);
          button.addEventListener('click', () => {
            this.#galleryIndex = index;
            this.#renderPreview(product, variant);
          });
          return button;
        })
      );
    }

    thumbs.querySelectorAll('.sb__thumb').forEach((button) => {
      button.setAttribute('aria-current', String(Number(button.dataset.index) === this.#galleryIndex));
    });
  }

  #render() {
    this.#normalise();
    const product = this.product;

    this.#renderOptions('presentation', this.#option(this.presentationName), 'sb__segment');
    this.#renderOptions('size', this.#option(this.sizeName), 'sb__card');
    this.#renderFrequency();

    const variant = this.#findVariant();
    this.#renderPreview(product, variant);

    const set = (selector, text) => {
      const node = this.querySelector(selector);
      if (node) node.textContent = text;
    };

    const presentation = this.state.options[this.#option(this.presentationName)?.name];
    const size = this.state.options[this.#option(this.sizeName)?.name];
    const plan = product.plans.find((entry) => String(entry.id) === this.state.plan);

    set('[data-product-title]', product.productTitle || product.title);
    set('[data-product-text]', product.description);
    set('[data-preview-title]', product.title);
    set('[data-preview-detail]', [presentation, size].filter(Boolean).join(' · '));
    set('[data-summary-line]', [product.title, presentation, size, plan?.name].filter(Boolean).join(' · '));
    set('[data-first-delivery]', this.#firstDelivery());

    const price = variant ? variant.planPrices[this.state.plan] || variant.price : '';
    const priceNode = this.querySelector('[data-summary-price]');
    if (priceNode instanceof HTMLElement) {
      priceNode.hidden = !price;
      priceNode.textContent = price ? `${price} ${this.dataset.textPerDelivery || ''}`.trim() : '';
    }

    const cardNode = this.querySelector('[data-summary-card]');
    const card = this.querySelector('input[name$="-gift-card"]:checked');
    if (cardNode instanceof HTMLElement) {
      cardNode.hidden = !(card instanceof HTMLInputElement);
      if (card instanceof HTMLInputElement) {
        cardNode.textContent = [`${this.dataset.textCard}: ${card.dataset.label}`, card.dataset.priceLabel]
          .filter(Boolean)
          .join(' · ');
      }
    }

    this.#showError('');
    const button = this.querySelector('[data-add-to-cart]');
    if (button instanceof HTMLButtonElement) {
      button.disabled = this.zipBlocked || !variant || !variant.available;
    }
    if (this.zipBlocked) this.#showError(this.dataset.textZipBlocked || '');
    if (variant && !variant.available) this.#showError(this.dataset.textSoldOut || '');
    if (!variant) this.#showError(this.dataset.textUnavailable || '');
  }

  /**
   * @param {string} step
   * @param {{ name: string, values: string[] } | undefined} option
   * @param {string} itemClass
   */
  #renderOptions(step, option, itemClass) {
    const container = this.querySelector(`[data-options="${step}"]`);
    const wrapper = this.querySelector(`[data-step="${step}"]`);
    if (!(container instanceof HTMLElement) || !(wrapper instanceof HTMLElement)) return;

    wrapper.hidden = !option || option.values.length < 2;
    container.replaceChildren();
    if (!option) return;

    for (const value of option.values) {
      const available = this.product.variants.some((variant) => variant.available && variant.options.includes(value));
      const label = document.createElement('label');
      label.className = itemClass;

      const input = document.createElement('input');
      input.className = 'sb__radio';
      input.type = 'radio';
      input.name = `${this.id || 'sb'}-${step}`;
      input.value = value;
      input.dataset.option = option.name;
      input.checked = this.state.options[option.name] === value;
      input.disabled = !available;
      label.append(input);

      const icon = this.icons[value.toLowerCase()];
      if (icon) {
        const image = document.createElement('img');
        image.className = 'sb__card-image';
        image.src = icon;
        image.alt = '';
        image.loading = 'lazy';
        label.append(image);
      }

      const text = document.createElement('span');
      text.className = itemClass === 'sb__card' ? 'sb__card-title' : '';
      text.textContent = value;
      label.append(text);
      container.append(label);
    }
  }

  #renderFrequency() {
    const container = this.querySelector('[data-options="frequency"]');
    if (!(container instanceof HTMLElement)) return;
    container.replaceChildren();

    if (this.product.plans.length === 0) {
      const note = document.createElement('p');
      note.className = 'sb__note';
      note.textContent = this.dataset.textNoPlans || '';
      container.append(note);
      return;
    }

    for (const plan of this.product.plans) {
      const label = document.createElement('label');
      label.className = 'sb__pill';
      const input = document.createElement('input');
      input.className = 'sb__radio';
      input.type = 'radio';
      input.name = 'frequency';
      input.value = String(plan.id);
      input.checked = this.state.plan === String(plan.id);
      label.append(input, document.createTextNode(plan.name));
      container.append(label);
    }
  }

  /** The next delivery day on or after today, skipping to the following week once the cut-off has passed */
  #firstDelivery() {
    const cutoff = Number(this.dataset.cutoffDay || 2);
    const delivery = Number(this.dataset.deliveryDay || 5);
    const date = new Date();
    date.setHours(12, 0, 0, 0);

    // Up to the cut-off day this week's delivery is still open; after it, the next one
    let days = delivery - date.getDay();
    if (date.getDay() > cutoff) days += 7;
    date.setDate(date.getDate() + days);

    return date.toLocaleDateString(this.dataset.locale || undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }

  /** @param {string} message */
  #showError(message) {
    const node = this.querySelector('[data-error]');
    if (!(node instanceof HTMLElement)) return;
    node.textContent = message;
    node.hidden = !message;
  }

  /**
   * Shows the added items in the side cart, like the normal Add to cart does.
   * Returns false when the store uses a cart page instead, so the caller can redirect.
   * @param {Array<{ id: number, quantity: number }>} items
   * @param {Record<string, string> | undefined} sections Rendered cart sections from the add response.
   * @returns {Promise<boolean>}
   */
  async #openCartDrawer(items, sections) {
    const drawer = document.querySelector('theme-drawer#cart-drawer');
    if (!drawer || !document.querySelector('cart-drawer-component')) return false;
    try {
      const { CartLinesUpdateEvent } = await import('@shopify/events');
      const response = await fetch(`${this.dataset.cartUrl || '/cart'}.js`, {
        headers: { Accept: 'application/json' },
        credentials: 'same-origin',
      });
      if (!response.ok) return false;
      const ajaxCart = await response.json();
      this.dispatchEvent(
        new CartLinesUpdateEvent({
          action: 'add',
          context: 'product',
          lines: items.map((item) => ({ merchandiseId: String(item.id), quantity: item.quantity })),
          promise: Promise.resolve({
            cart: CartLinesUpdateEvent.createCartFromAjaxResponse(ajaxCart),
            detail: { items: ajaxCart.items, source: 'subscription-builder', sections, didError: false },
          }),
        })
      );
      // Open it here too, so it does not depend on the auto-open theme setting.
      if (typeof drawer.open === 'function' && !drawer.isOpen) drawer.open();
      return true;
    } catch {
      return false;
    }
  }

  /** @returns {string[]} Section ids of the cart item lists on the page (drawer and cart page). */
  #cartSectionIds() {
    const ids = [];
    for (const el of document.querySelectorAll('cart-items-component')) {
      if (el instanceof HTMLElement && el.dataset.sectionId) ids.push(el.dataset.sectionId);
    }
    return ids;
  }

  async #addToCart() {
    const variant = this.#findVariant();
    const button = this.querySelector('[data-add-to-cart]');
    if (!(button instanceof HTMLButtonElement)) return;

    if (this.zipBlocked || !this.zipVerified) {
      this.#showError(this.dataset.textZipBlocked || '');
      const input = this.querySelector('.sb__zip input');
      if (input instanceof HTMLElement) input.focus();
      return;
    }
    if (!variant || !variant.available) {
      this.#showError(this.dataset.textUnavailable || '');
      return;
    }
    if (this.product.plans.length === 0 || !this.state.plan) {
      this.#showError(this.dataset.textNoPlans || '');
      return;
    }

    /** @type {Record<string, string>} */
    const properties = {};
    const cardSet = this.querySelector('input[name$="-card-set"]:checked');
    if (cardSet instanceof HTMLInputElement) properties['Welcome card set'] = cardSet.value;

    const items = [];
    const giftCard = this.querySelector('input[name$="-gift-card"]:checked');
    if (giftCard instanceof HTMLInputElement) {
      properties['Gift card'] = giftCard.dataset.label || '';
      const message = this.querySelector('[data-message]');
      if (message instanceof HTMLTextAreaElement && message.value.trim()) {
        properties['Gift message'] = message.value.trim();
      }
      if (giftCard.dataset.variantId) {
        items.push({ id: Number(giftCard.dataset.variantId), quantity: 1 });
      }
    }

    for (const field of this.querySelectorAll('[data-preference]')) {
      if (field instanceof HTMLTextAreaElement && field.value.trim()) {
        properties[field.dataset.preference || ''] = field.value.trim();
      }
    }

    items.unshift({
      id: variant.id,
      quantity: 1,
      selling_plan: Number(this.state.plan),
      properties,
    });

    button.disabled = true;
    button.textContent = this.dataset.textAdding || '';
    this.#showError('');

    try {
      const response = await fetch(this.dataset.cartAddUrl || '', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ items, sections: this.#cartSectionIds().join(',') }),
      });
      if (!response.ok) throw new Error(String(response.status));
      const added = await response.json().catch(() => ({}));
      if (!(await this.#openCartDrawer(items, added.sections))) {
        window.location.href = this.dataset.cartUrl || '/cart';
        return;
      }
      button.disabled = false;
      button.textContent = button.dataset.label || '';
    } catch {
      this.#showError(this.dataset.textError || '');
      button.disabled = false;
      button.textContent = button.dataset.label || '';
    }
  }
}

if (!customElements.get('subscription-builder')) {
  customElements.define('subscription-builder', SubscriptionBuilder);
}
