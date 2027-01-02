document.addEventListener('DOMContentLoaded', async () => {
    const lang = (localStorage.getItem('sik_web_lang') || 'cz').toLowerCase();
    const form = document.getElementById('order-form');
    const errorBox = document.getElementById('order-error');
    const submitButton = document.getElementById('order-submit');
    const productId = new URLSearchParams(window.location.search).get('product');
    let packetaPoint = '';
    let pplPoint = '';

    async function loadJson(name) {
        const res = await fetch(`../data/${name}?t=${Date.now()}`);
        if (!res.ok) throw new Error(`Chyba při načítání ${name}`);
        return res.json();
    }

    let textsCz, textsEn, shopCz, shopEn, settings;
    try {
        [textsCz, textsEn, shopCz, shopEn, settings] = await Promise.all(
            ['objednavka.json', 'objednavka_en.json', 'e-shop.json', 'e-shop_en.json', 'order-settings.json'].map(loadJson)
        );
    } catch (err) {
        console.error(err);
        return;
    }

    const texts = lang === 'en' ? textsEn : textsCz;
    const findProduct = shop => (shop.products || []).find(p => String(p.id) === String(productId));
    const product = findProduct(lang === 'en' ? shopEn : shopCz);

    if (!product) {
        window.location.replace('e-shop.html');
        return;
    }

    const isService = product.type === 'service';
    const toNumber = value => Number(String(value ?? '').replace(/\s/g, '').replace(',', '.')) || 0;
    const currency = lang === 'en' ? 'EUR' : 'Kč';
    const money = value => `${lang === 'en' ? value.toLocaleString('en-US').replace(/,/g, ' ') : value.toLocaleString('cs-CZ')} ${currency}`;
    const unitPrice = lang === 'en'
        ? toNumber(product.eurPrice) || Math.round(toNumber(product.price) / 25)
        : toNumber(product.price);
    const shippingPrice = method => {
        if (method === 'osobne') return 0;
        const key = { zasilkovna: 'priceZasilkovna', ppl_box: 'pricePplBox', ppl: 'pricePpl' }[method];
        return toNumber(settings[lang === 'en' ? `${key}Eur` : key]);
    };
    const account = () => lang === 'en'
        ? [settings.iban, settings.bic && `BIC ${settings.bic}`].filter(Boolean).join(', ')
        : settings.bankAccount || settings.iban || '';

    document.querySelectorAll('[data-text]').forEach(el => {
        el.textContent = texts[el.dataset.text] || '';
    });
    document.title = `SIK-GROUP | ${texts.title}`;

    const image = String(product.image || 'img/drone.png').replace(/^(\.\.\/|public\/)/, '');
    const imageElement = document.getElementById('order-image');
    imageElement.src = image.startsWith('http') ? image : `../${image}`;
    imageElement.alt = product.title;
    document.getElementById('order-product-name').textContent = product.title;
    document.getElementById('order-stock').textContent = ['skladem', 'in stock'].includes(product.stock) ? texts.inStockText : texts.customBuildText;
    document.getElementById('order-back').href = `e-shop.html?product=${encodeURIComponent(product.id)}`;
    form.elements.jazyk.value = lang.toUpperCase();

    ['zasilkovna', 'ppl_box', 'ppl', 'osobne'].forEach(method => {
        const price = shippingPrice(method);
        document.getElementById(`price-${method}`).textContent = price ? money(price) : texts.freeText;
    });

    if (isService) {
        ['block-delivery', 'block-payment', 'order-qty', 'row-goods', 'row-shipping'].forEach(id => {
            document.getElementById(id).hidden = true;
        });
        const serviceTexts = { title: 'serviceTitle', noteLabel: 'serviceNoteLabel', totalLabel: 'servicePriceLabel', submitText: 'serviceSubmitText', doneTitle: 'serviceDoneTitle', doneText: 'serviceDoneText' };
        Object.entries(serviceTexts).forEach(([key, serviceKey]) => {
            document.querySelectorAll(`[data-text="${key}"]`).forEach(el => {
                el.textContent = texts[serviceKey] || '';
            });
        });
        document.getElementById('order-stock').textContent = texts.serviceStockText;
        document.title = `SIK-GROUP | ${texts.serviceTitle}`;
    }

    const quantity = () => Math.min(10, Math.max(1, Math.round(toNumber(form.elements.mnozstvi.value)) || 1));

    function update() {
        const delivery = form.elements.doprava.value;
        const goods = unitPrice * quantity();

        document.querySelectorAll('.order-sub').forEach(sub => {
            sub.hidden = sub.dataset.delivery !== delivery;
        });

        if (delivery !== 'osobne') form.elements.platba.value = 'prevod';

        document.getElementById('sum-goods').textContent = money(goods);
        document.getElementById('sum-shipping').textContent = shippingPrice(delivery) ? money(shippingPrice(delivery)) : texts.freeText;
        document.getElementById('sum-total').textContent = money(isService ? unitPrice : goods + shippingPrice(delivery));
    }

    // Mapa výdejních míst Zásilkovny (jen s vyplněným API klíčem)
    if (settings.packetaApiKey) {
        const script = document.createElement('script');
        script.src = 'https://widget.packeta.com/v6/www/js/library.js';
        script.onload = () => {
            document.getElementById('packeta-widget').hidden = false;
            document.getElementById('packeta-manual').hidden = true;
        };
        document.head.appendChild(script);

        document.getElementById('packeta-pick').addEventListener('click', () => {
            window.Packeta.Widget.pick(settings.packetaApiKey, point => {
                if (!point) return;
                packetaPoint = `${point.name} (ID ${point.id})`;
                document.getElementById('packeta-chosen').textContent = point.name;
                errorBox.hidden = true;
            }, { language: lang === 'en' ? 'en' : 'cs', country: 'cz' });
        });
    }

    // Mapa výdejních míst a boxů PPL (jen s vyplněným API klíčem)
    if (settings.pplApiKey) {
        const toggleMap = enabled => {
            document.getElementById('ppl-widget').hidden = !enabled;
            document.getElementById('ppl-manual').hidden = enabled;
        };
        const widget = document.createElement('ppl-access-point-widget');
        widget.setAttribute('api-key', settings.pplApiKey);
        widget.setAttribute('config', JSON.stringify({
            viewMode: 'modal',
            defaultLang: lang === 'en' ? 'en' : 'cs',
            defaultCountry: 'CZ',
            allowedCountries: ['CZ']
        }));
        widget.addEventListener('ppl-accesspointwidget-select', event => {
            const point = event.detail;
            if (!point) return;
            pplPoint = point.name ? `${point.name} (${point.code})` : point.code;
            document.getElementById('ppl-chosen').textContent = pplPoint;
            errorBox.hidden = true;
        });
        widget.addEventListener('ppl-accesspointwidget-error', event => {
            console.error(event.detail);
            toggleMap(false);
        });

        const script = document.createElement('script');
        script.src = 'https://www.ppl.cz/accesspointwidget/loader.js';
        document.head.appendChild(script);

        customElements.whenDefined('ppl-access-point-widget').then(() => {
            document.body.appendChild(widget);
            toggleMap(true);
        });

        document.getElementById('ppl-pick').addEventListener('click', () => widget.open());
    }

    function showError(message, field) {
        errorBox.textContent = message;
        errorBox.hidden = false;
        if (field) {
            field.classList.add('field-error');
            field.focus();
        }
    }

    function deliveryDetail(delivery) {
        const value = name => form.elements[name].value.trim();
        if (delivery === 'ppl') return value('ulice') && value('mesto') && value('psc') ? `${value('ulice')}, ${value('psc')} ${value('mesto')}` : '';
        if (delivery === 'zasilkovna') return document.getElementById('packeta-manual').hidden ? packetaPoint : value('vydejni_misto');
        if (delivery === 'ppl_box') return document.getElementById('ppl-manual').hidden ? pplPoint : value('ppl_misto');
        return '-';
    }

    form.addEventListener('input', event => {
        event.target.classList.remove('field-error');
        if (event.target.name === 'platba' && event.target.value === 'hotove') form.elements.doprava.value = 'osobne';
        errorBox.hidden = true;
        update();
    });
    form.addEventListener('change', update);

    form.addEventListener('submit', async event => {
        event.preventDefault();
        const { jmeno, email, telefon } = form.elements;
        const delivery = form.elements.doprava.value;

        if (form.elements.web.value) return;
        if (jmeno.value.trim().length < 2) return showError(texts.errorName, jmeno);
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.value.trim())) return showError(texts.errorEmail, email);
        if (telefon.value.replace(/\D/g, '').length < 9) return showError(texts.errorPhone, telefon);
        if (isService && form.elements.poznamka.value.trim().length < 5) {
            return showError(texts.errorDescription, form.elements.poznamka);
        }
        if (!isService && !deliveryDetail(delivery)) {
            return showError(delivery === 'ppl' ? texts.errorAddress : texts.errorPoint);
        }
        if (!settings.webhookUrl) return showError(texts.errorSend);

        const now = new Date();
        const pad = value => String(value).padStart(2, '0');
        const orderNumber = `${pad(now.getFullYear() % 100)}${pad(now.getMonth() + 1)}${pad(now.getDate())}${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;

        const mailLang = form.elements.jazyk.value;
        const mailTexts = mailLang === 'EN' ? textsEn : textsCz;
        const mailProduct = findProduct(mailLang === 'EN' ? shopEn : shopCz) || product;
        const deliveryName = { zasilkovna: mailTexts.deliveryZasilkovna, ppl_box: mailTexts.deliveryPplBox, ppl: mailTexts.deliveryPpl, osobne: mailTexts.deliveryPickup }[delivery];
        const payment = form.elements.platba.value;
        const total = unitPrice * quantity() + shippingPrice(delivery);

        const payload = new URLSearchParams({
            cislo: orderNumber,
            jazyk: mailLang,
            jmeno: jmeno.value.trim(),
            email: email.value.trim(),
            telefon: telefon.value.trim(),
            produkt: mailProduct.title,
            mnozstvi: quantity(),
            cena_za_kus: money(unitPrice),
            doprava: deliveryName,
            doprava_detail: deliveryDetail(delivery),
            cena_dopravy: money(shippingPrice(delivery)),
            platba: payment === 'hotove' ? mailTexts.paymentCash : mailTexts.paymentTransfer,
            ucet: payment === 'prevod' ? account() : '-',
            celkem: money(total),
            poznamka: form.elements.poznamka.value.trim() || '-'
        });

        if (isService) {
            payload.set('mnozstvi', 1);
            payload.set('doprava', mailTexts.serviceDelivery);
            payload.set('doprava_detail', '-');
            payload.set('cena_dopravy', '-');
            payload.set('platba', mailTexts.servicePayment);
            payload.set('ucet', '-');
            payload.set('celkem', money(unitPrice));
        }

        const originalText = submitButton.textContent;
        submitButton.textContent = texts.sendingText;
        submitButton.disabled = true;

        try {
            await fetch(settings.webhookUrl, { method: 'POST', mode: 'no-cors', body: payload });
        } catch (err) {
            console.error(err);
            submitButton.textContent = originalText;
            submitButton.disabled = false;
            return showError(texts.errorSend);
        }

        const rows = [[texts.orderNumberLabel, orderNumber]];
        if (!isService) rows.push([texts.totalLabel, money(total)]);
        if (!isService && payment === 'prevod' && account()) {
            rows.push([texts.accountLabel, account()], [texts.symbolLabel, orderNumber]);
        }

        const details = document.getElementById('done-details');
        rows.forEach(([label, value]) => {
            const row = document.createElement('div');
            const term = document.createElement('dt');
            const description = document.createElement('dd');
            term.textContent = label;
            description.textContent = value;
            row.append(term, description);
            details.appendChild(row);
        });

        document.getElementById('done-note').textContent = payment === 'hotove'
            ? texts.doneCashText
            : account() ? texts.doneTransferText : texts.doneNoAccountText;

        document.getElementById('done-note').hidden = isService;
        form.hidden = true;
        document.getElementById('order-done').hidden = false;
        window.scrollTo(0, 0);
    });

    update();
    form.hidden = false;
});
