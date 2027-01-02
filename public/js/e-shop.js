document.addEventListener('DOMContentLoaded', () => {

    let productsData = [];
    let baseSubtitleText = "";
    let filterBtnHide = "Skrýt filtry";
    let filterBtnShow = "Zobrazit filtry";
    let currencyTextGlobal = "Kč";

    const catalogView = document.getElementById('shop-catalog-view');
    const detailView = document.getElementById('product-detail-view');
    const pdpBackBtn = document.getElementById('pdp-back-btn');
    const pdpBackLabel = document.getElementById('pdp-back-label');
    const pdpBreadcrumb = document.getElementById('pdp-breadcrumb');
    const pdpMediaStream = document.getElementById('pdp-media-stream');
    const pdpStockPill = document.getElementById('pdp-stock-pill');
    let orderTexts = {};
    const pdpSpecsBlock = document.getElementById('pdp-specs-block');
    const pdpRelatedSection = document.getElementById('pdp-related-section');
    const pdpRelatedTitle = document.getElementById('pdp-related-title');
    const pdpRelatedGrid = document.getElementById('pdp-related-grid');

    const productGrid = document.getElementById('product-grid');
    const categoryFilterList = document.getElementById('category-filter-list');
    const stockCheckboxes = document.querySelectorAll('.stock-filter');

    const minRange = document.getElementById('price-min-range');
    const maxRange = document.getElementById('price-max-range');
    const minValSpan = document.getElementById('price-min-value');
    const maxValSpan = document.getElementById('price-max-value');
    const sliderTrack = document.getElementById('slider-track');
    const priceMinLabel = document.getElementById('price-min-label');
    const priceMaxLabel = document.getElementById('price-max-label');

    const productCountSpan = document.getElementById('product-count') || document.querySelector('.tech-subtitle');

    let minPrice = 0;
    let maxPrice = 50000;
    const priceGap = 1;

    function getActiveLang() {
        return (localStorage.getItem('sik_web_lang') || 'cz').toLowerCase();
    }

    function parseSafeNumber(val, fallback = 0) {
        if (val === null || val === undefined || val === '') return fallback;
        if (typeof val === 'number') return isNaN(val) ? fallback : val;
        const cleaned = String(val).replace(/[^\d.,-]/g, '').replace(',', '.');
        const parsed = parseFloat(cleaned);
        return isNaN(parsed) ? fallback : parsed;
    }

    function getProductActivePrice(product, lang = getActiveLang()) {
        const czk = parseSafeNumber(product.price, 0);
        const eur = parseSafeNumber(product.eurPrice, Math.round(czk / 25));
        return lang === 'en' ? eur : czk;
    }

    function resolveAssetPath(rawPath, defaultFolder = 'img') {
        if (!rawPath) return '../img/drone.png';
        if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) return rawPath;
        let clean = String(rawPath)
            .replace(/^\/?sik-group\//i, '')
            .replace(/^(\.\.\/)+/, '')
            .replace(/^\.?\//, '')
            .replace(/^public\//, '');
        if (!clean.includes('/')) {
            clean = `${defaultFolder}/${clean}`;
        }
        return '../' + clean;
    }

    // Sestaví média v pořadí: 1. 3D model (je-li zadán), 2. Hlavní náhledová fotka, 3. Další fotky
    function buildProductMediaItems(product) {
        const items = [];
        const modelRaw = product.model3d || product.model || product.modelUrl || '';

        if (modelRaw && String(modelRaw).trim() !== '') {
            const trimmed = String(modelRaw).trim();
            const isEmbed = /^https?:\/\//i.test(trimmed) && !/\.(glb|gltf)(\?.*)?$/i.test(trimmed);
            items.push({
                type: '3d',
                src: isEmbed ? trimmed : resolveAssetPath(trimmed, 'models'),
                isEmbed
            });
        }

        const seenImages = new Set();
        const mainImgSrc = resolveAssetPath(product.image || 'img/drone.png', 'img');
        items.push({ type: 'image', src: mainImgSrc, isMainPhoto: true });
        seenImages.add(mainImgSrc);

        if (Array.isArray(product.images)) {
            product.images.forEach(entry => {
                const raw = typeof entry === 'string' ? entry : entry?.image;
                if (raw) {
                    const resolved = resolveAssetPath(raw, 'img');
                    if (!seenImages.has(resolved)) {
                        items.push({ type: 'image', src: resolved, isMainPhoto: false });
                        seenImages.add(resolved);
                    }
                }
            });
        }

        return items;
    }

    // ==========================================================================
    // DYNAMICKÉ VYKRESLENÍ KATEGORIÍ DO FILTRU
    // ==========================================================================
    function renderCategoryFilters(shopData, activeLang) {
        if (!categoryFilterList) return;

        let categories = [];
        if (Array.isArray(shopData.categories) && shopData.categories.length > 0) {
            categories = shopData.categories;
        } else {
            categories = [
                { id: 'cinematic', label: shopData.catCinematicText || 'Cinematic' },
                { id: 'longrange', label: shopData.catLongrangeText || 'SPECIAL' },
                { id: 'freestyle', label: shopData.catFreestyleText || 'Freestyle' }
            ];
        }

        const allLabel = shopData.catAllText || (activeLang === 'en' ? 'All' : 'Všechny');

        categoryFilterList.innerHTML = '';

        const allLi = document.createElement('li');
        allLi.innerHTML = `
            <label class="tech-checkbox-label">
                <input type="checkbox" class="category-filter-all" value="all" checked>
                <span class="custom-box"></span> <span>${allLabel}</span>
            </label>
        `;
        categoryFilterList.appendChild(allLi);

        categories.forEach(cat => {
            const li = document.createElement('li');
            li.innerHTML = `
                <label class="tech-checkbox-label">
                    <input type="checkbox" class="category-filter" value="${String(cat.id).toLowerCase().trim()}">
                    <span class="custom-box"></span> <span>${cat.label}</span>
                </label>
            `;
            categoryFilterList.appendChild(li);
        });

        const allCheckbox = categoryFilterList.querySelector('.category-filter-all');
        const specificCheckboxes = categoryFilterList.querySelectorAll('.category-filter');

        if (allCheckbox) {
            allCheckbox.addEventListener('change', () => {
                if (allCheckbox.checked) {
                    specificCheckboxes.forEach(cb => { cb.checked = false; });
                } else {
                    const anyChecked = Array.from(specificCheckboxes).some(cb => cb.checked);
                    if (!anyChecked) {
                        allCheckbox.checked = true;
                    }
                }
                updateShop();
            });
        }

        specificCheckboxes.forEach(cb => {
            cb.addEventListener('change', () => {
                const anyChecked = Array.from(specificCheckboxes).some(item => item.checked);
                if (allCheckbox) {
                    allCheckbox.checked = !anyChecked;
                }
                updateShop();
            });
        });
    }

    // ==========================================================================
    // 1. DYNAMICKÉ NAČTENÍ Z E-SHOP.JSON
    // ==========================================================================
    async function fetchAllShopData() {
        try {
            const activeLang = getActiveLang();
            const fileName = activeLang === 'en' ? 'e-shop_en.json' : 'e-shop.json';
            const jsonPath = `../data/${fileName}`;

            const res = await fetch(jsonPath + '?t=' + Date.now());
            if (res.ok) {
                const shopData = await res.json();

                if (shopData.mainTitle && document.getElementById('eshop-main-title')) {
                    document.getElementById('eshop-main-title').textContent = shopData.mainTitle;
                }
                if (shopData.mainSubtitle) {
                    baseSubtitleText = shopData.mainSubtitle;
                }
                if (shopData.filterBtnHideText) filterBtnHide = shopData.filterBtnHideText;
                if (shopData.filterBtnShowText) filterBtnShow = shopData.filterBtnShowText;
                
                currencyTextGlobal = activeLang === 'en' ? 'EUR' : (shopData.currencyText || 'Kč');

                const filterBtnTextEl = document.getElementById('eshop-filter-btn-text');
                if (filterBtnTextEl) filterBtnTextEl.textContent = filterBtnHide;

                if (shopData.sortRecommended) {
                    if (document.getElementById('eshop-sort-current')) document.getElementById('eshop-sort-current').textContent = shopData.sortRecommended;
                    if (document.getElementById('eshop-sort-recommended')) document.getElementById('eshop-sort-recommended').textContent = shopData.sortRecommended;
                }
                if (shopData.sortPriceAsc && document.getElementById('eshop-sort-price-asc')) {
                    document.getElementById('eshop-sort-price-asc').textContent = shopData.sortPriceAsc;
                }
                if (shopData.sortPriceDesc && document.getElementById('eshop-sort-price-desc')) {
                    document.getElementById('eshop-sort-price-desc').textContent = shopData.sortPriceDesc;
                }

                if (shopData.resetAllFiltersText && document.getElementById('reset-all-filters-btn')) {
                    document.getElementById('reset-all-filters-btn').textContent = shopData.resetAllFiltersText;
                }
                if (shopData.captionCategories && document.getElementById('caption-categories')) {
                    document.getElementById('caption-categories').textContent = shopData.captionCategories;
                }

                renderCategoryFilters(shopData, activeLang);

                if (shopData.captionPriceRange && document.getElementById('caption-price-range')) {
                    document.getElementById('caption-price-range').textContent = shopData.captionPriceRange;
                }
                if (shopData.pricePrefixFrom && document.getElementById('price-prefix-from')) {
                    document.getElementById('price-prefix-from').textContent = shopData.pricePrefixFrom;
                }
                if (shopData.pricePrefixTo && document.getElementById('price-prefix-to')) {
                    document.getElementById('price-prefix-to').textContent = shopData.pricePrefixTo;
                }
                
                const priceCurrencyEl = document.getElementById('price-currency');
                if (priceCurrencyEl) {
                    priceCurrencyEl.textContent = currencyTextGlobal;
                }

                if (shopData.resetPriceText && document.getElementById('reset-price-btn')) {
                    document.getElementById('reset-price-btn').textContent = shopData.resetPriceText;
                }
                if (shopData.captionStock && document.getElementById('caption-stock')) {
                    document.getElementById('caption-stock').textContent = shopData.captionStock;
                }
                if (shopData.stockInStockText && document.getElementById('label-stock-instock')) {
                    document.getElementById('label-stock-instock').textContent = shopData.stockInStockText;
                }
                if (shopData.modalDescHeading && document.getElementById('modal-desc-heading')) {
                    document.getElementById('modal-desc-heading').textContent = shopData.modalDescHeading;
                }
                if (shopData.modalSpecsHeading && document.getElementById('modal-specs-heading')) {
                    document.getElementById('modal-specs-heading').textContent = shopData.modalSpecsHeading;
                }

                orderTexts = { goods: shopData.modalOrderText, service: shopData.modalInquiryText };

                productsData = shopData.products || [];
                initShop();

                // Pokud je v URL ?product=ID, otevře rovnou detail daného produktu
                const urlParams = new URLSearchParams(window.location.search);
                const preselectedId = urlParams.get('product');
                if (preselectedId) {
                    const found = productsData.find(p => String(p.id) === String(preselectedId));
                    if (found) openProductDetail(found, false);
                }
            }
        } catch (err) {
            console.error('Chyba při načítání e-shop JSON dat:', err);
        }
    }

    // ==========================================================================
    // 2. GENERÁTOR KARET PRODUKTŮ DO GRIDU
    // ==========================================================================
    function createProductCardElement(product, activeLang) {
        const card = document.createElement('div');
        card.className = 'tech-card';
        
        const cleanPrice = parseSafeNumber(product.price, 0);
        const cleanEurPrice = parseSafeNumber(product.eurPrice, Math.round(cleanPrice / 25));

        const mainPriceToUse = getProductActivePrice(product, activeLang);
        const secondaryPriceToUse = activeLang === 'en' ? cleanPrice : cleanEurPrice;
        const secondaryCurrency = activeLang === 'en' ? 'CZK' : 'EUR';

        card.setAttribute('data-price', mainPriceToUse);
        card.setAttribute('data-category', (product.category || '').toLowerCase().trim());
        card.setAttribute('data-stock', product.stock === 'in stock' ? 'skladem' : (product.stock || 'skladem'));
        card.setAttribute('data-id', product.id || Date.now());

        const formattedPrice = mainPriceToUse.toLocaleString('cs-CZ');
        const formattedSecondaryPrice = secondaryPriceToUse.toLocaleString('cs-CZ');
        const imagePath = resolveAssetPath(product.image || 'img/drone.png', 'img');
        const tagText = product.tag || product.categoryLabel || 'FPV Spec';

        card.innerHTML = `
            <div class="tech-img-wrapper">
                <img src="${imagePath}" alt="${product.title || 'Produkt'}" loading="lazy">
                <div class="tech-card-overlay"><span>${activeLang === 'en' ? 'View product' : 'Zobrazit detail'}</span></div>
            </div>
            <div class="tech-card-meta">
                <div class="tech-card-row">
                    <span class="tech-spec-tag">${tagText}</span>
                    <span class="tech-card-price">${formattedPrice} ${currencyTextGlobal} <span class="card-price-eur">/ ${formattedSecondaryPrice} ${secondaryCurrency}</span></span>
                </div>
                <h3 class="tech-card-title">${product.title || 'Bez názvu'}</h3>
            </div>
        `;

        card.addEventListener('click', () => openProductDetail(product, true));
        return card;
    }

    function renderProducts(items) {
        if (!productGrid) return;
        productGrid.innerHTML = '';

        const activeLang = getActiveLang();

        if (!items || items.length === 0) {
            productGrid.innerHTML = `<p style="color: #666; padding: 40px 0;">${activeLang === 'en' ? 'No products match the selected filters.' : 'Žádné produkty neodpovídají zvoleným filtrům.'}</p>`;
            return;
        }

        items.forEach(product => {
            productGrid.appendChild(createProductCardElement(product, activeLang));
        });
    }

    // ==========================================================================
    // 3. INICIALIZACE CENOVÉHO FILTRU
    // ==========================================================================
    function initShop() {
        const activeLang = getActiveLang();
        renderProducts(productsData);

        if (productsData.length > 0) {
            const validPrices = productsData.map(p => getProductActivePrice(p, activeLang));
            minPrice = Math.min(...validPrices);
            maxPrice = Math.max(...validPrices);

            if (maxPrice <= minPrice) {
                maxPrice = minPrice + (activeLang === 'en' ? 400 : 10000);
            }
        } else {
            minPrice = 0;
            maxPrice = activeLang === 'en' ? 2000 : 50000;
        }

        if (minRange && maxRange) {
            minRange.min = String(minPrice);
            minRange.max = String(maxPrice);
            minRange.value = String(minPrice);
            minRange.step = "1";

            maxRange.min = String(minPrice);
            maxRange.max = String(maxPrice);
            maxRange.value = String(maxPrice);
            maxRange.step = "1";

            if (priceMinLabel) priceMinLabel.textContent = `${minPrice.toLocaleString('cs-CZ')} ${currencyTextGlobal}`;
            if (priceMaxLabel) priceMaxLabel.textContent = `${maxPrice.toLocaleString('cs-CZ')} ${currencyTextGlobal}`;
        }

        updateShop();
    }

    function updateSliderTrack() {
        if (!minRange || !maxRange || !sliderTrack) return;
        const currentMin = parseFloat(minRange.value) || minPrice;
        const currentMax = parseFloat(maxRange.value) || maxPrice;
        const range = maxPrice - minPrice;

        if (range <= 0) return;

        const percentMin = Math.max(0, Math.min(100, ((currentMin - minPrice) / range) * 100));
        const percentMax = Math.max(0, Math.min(100, ((currentMax - minPrice) / range) * 100));

        sliderTrack.style.background = `linear-gradient(to right, #222222 ${percentMin}%, #00D1C7 ${percentMin}%, #00D1C7 ${percentMax}%, #222222 ${percentMax}%)`;
    }

    // ==========================================================================
    // 4. LOGIKA FILTROVÁNÍ
    // ==========================================================================
    function updateShop() {
        if (!productGrid) return;
        const cards = productGrid.querySelectorAll('.tech-card');

        const currentCategoryCheckboxes = document.querySelectorAll('.category-filter');
        const activeCategories = Array.from(currentCategoryCheckboxes)
            .filter(cb => cb.checked)
            .map(cb => cb.value.toLowerCase().trim());

        const activeStock = Array.from(stockCheckboxes).filter(cb => cb.checked).map(cb => cb.value);

        const isDefaultMin = minRange ? (parseFloat(minRange.value) <= minPrice) : true;
        const isDefaultMax = maxRange ? (parseFloat(maxRange.value) >= maxPrice) : true;

        const currentMinPrice = (minRange && !isDefaultMin) ? parseSafeNumber(minRange.value, -Infinity) : -Infinity;
        const currentMaxPrice = (maxRange && !isDefaultMax) ? parseSafeNumber(maxRange.value, Infinity) : Infinity;

        const displayMin = minRange ? parseFloat(minRange.value) : minPrice;
        const displayMax = maxRange ? parseFloat(maxRange.value) : maxPrice;

        if (minValSpan) minValSpan.textContent = displayMin.toLocaleString('cs-CZ');
        if (maxValSpan) maxValSpan.textContent = displayMax.toLocaleString('cs-CZ');

        updateSliderTrack();

        let visibleCount = 0;

        cards.forEach(card => {
            const productCategory = (card.getAttribute('data-category') || '').toLowerCase().trim();
            const productStock = card.getAttribute('data-stock');
            const productPrice = parseSafeNumber(card.getAttribute('data-price'), 0);

            const matchCategory = (activeCategories.length === 0) || activeCategories.includes(productCategory);
            const matchStock = (activeStock.length === 0) || activeStock.includes(productStock);
            const matchPrice = productPrice >= currentMinPrice && productPrice <= currentMaxPrice;

            if (matchCategory && matchStock && matchPrice) {
                card.style.display = 'flex';
                visibleCount++;
            } else {
                card.style.display = 'none';
            }
        });

        const activeLang = getActiveLang();
        let countText = '';
        if (activeLang === 'en') {
            if (visibleCount === 1) countText = `(1 product)`;
            else countText = `(${visibleCount} products)`;
        } else {
            if (visibleCount === 1) countText = `(1 produkt)`;
            else if (visibleCount > 1 && visibleCount < 5) countText = `(${visibleCount} produkty)`;
            else countText = `(${visibleCount} produktů)`;
        }

        if (productCountSpan) {
            productCountSpan.textContent = `${baseSubtitleText} ${countText}`;
        }
    }

    if (minRange && maxRange) {
        minRange.addEventListener('input', () => {
            if (parseFloat(maxRange.value) - parseFloat(minRange.value) < priceGap) {
                minRange.value = parseFloat(maxRange.value) - priceGap;
            }
            updateShop();
        });

        maxRange.addEventListener('input', () => {
            if (parseFloat(maxRange.value) - parseFloat(minRange.value) < priceGap) {
                maxRange.value = parseFloat(minRange.value) + priceGap;
            }
            updateShop();
        });
    }

    // ==========================================================================
    // 5. SKRÝVÁNÍ FILTRŮ A RESET TLAČÍTKA
    // ==========================================================================
    const toggleFilterBtn = document.getElementById('toggle-filter-btn');
    const shopLayoutContainer = document.getElementById('shop-layout-container');
    const btnText = toggleFilterBtn ? toggleFilterBtn.querySelector('.btn-text') : null;

    if (toggleFilterBtn && shopLayoutContainer) {
        toggleFilterBtn.addEventListener('click', () => {
            shopLayoutContainer.classList.toggle('filters-hidden');
            if (btnText) {
                btnText.textContent = shopLayoutContainer.classList.contains('filters-hidden') ? filterBtnShow : filterBtnHide;
            }
        });
    }

    document.getElementById('reset-price-btn')?.addEventListener('click', () => {
        if (minRange && maxRange) {
            minRange.value = minPrice;
            maxRange.value = maxPrice;
            updateShop();
        }
    });

    document.getElementById('reset-all-filters-btn')?.addEventListener('click', () => {
        const allCheckbox = document.querySelector('.category-filter-all');
        if (allCheckbox) allCheckbox.checked = true;
        document.querySelectorAll('.category-filter').forEach(cb => cb.checked = false);
        stockCheckboxes.forEach(cb => cb.checked = false);
        if (minRange && maxRange) {
            minRange.value = minPrice;
            maxRange.value = maxPrice;
        }
        updateShop();
    });

    // ==========================================================================
    // 6. CELOSTRÁNKOVÝ DETAIL PRODUKTU + 3D MODEL + FOTKY + DOPORUČENÉ + LIGHTBOX
    // ==========================================================================
    const lightbox = document.getElementById('image-lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCloseBtn = document.getElementById('lightbox-close-btn');
    const lightboxPrevBtn = document.getElementById('lightbox-prev-btn');
    const lightboxNextBtn = document.getElementById('lightbox-next-btn');
    const lightboxCounter = document.getElementById('lightbox-counter');

    let currentLightboxImages = [];
    let currentLightboxIndex = 0;

    function updateLightboxSlide(index) {
        if (!currentLightboxImages.length || !lightboxImg) return;
        currentLightboxIndex = (index + currentLightboxImages.length) % currentLightboxImages.length;
        lightboxImg.src = currentLightboxImages[currentLightboxIndex];

        if (lightboxCounter) {
            lightboxCounter.textContent = currentLightboxImages.length > 1
                ? `${currentLightboxIndex + 1} / ${currentLightboxImages.length}`
                : '';
        }
    }

    function openLightboxAt(imageSrc) {
        if (!lightbox || !currentLightboxImages.length) return;
        const idx = currentLightboxImages.indexOf(imageSrc);
        updateLightboxSlide(idx >= 0 ? idx : 0);

        const hasMultiple = currentLightboxImages.length > 1;
        if (lightboxPrevBtn) lightboxPrevBtn.classList.toggle('hidden', !hasMultiple);
        if (lightboxNextBtn) lightboxNextBtn.classList.toggle('hidden', !hasMultiple);

        lightbox.classList.add('active');
        lightbox.setAttribute('aria-hidden', 'false');
    }

    function closeLightbox() {
        if (!lightbox) return;
        lightbox.classList.remove('active');
        lightbox.setAttribute('aria-hidden', 'true');
    }

    if (lightboxCloseBtn) lightboxCloseBtn.addEventListener('click', closeLightbox);
    if (lightboxImg) lightboxImg.addEventListener('click', closeLightbox);
    if (lightboxPrevBtn) {
        lightboxPrevBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            updateLightboxSlide(currentLightboxIndex - 1);
        });
    }
    if (lightboxNextBtn) {
        lightboxNextBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            updateLightboxSlide(currentLightboxIndex + 1);
        });
    }
    if (lightbox) {
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox) closeLightbox();
        });
    }

    function loadModelViewer() {
        if (document.getElementById('model-viewer-lib')) return;
        const script = document.createElement('script');
        script.id = 'model-viewer-lib';
        script.type = 'module';
        script.src = 'https://ajax.googleapis.com/ajax/libs/model-viewer/3.5.0/model-viewer.min.js';
        document.head.appendChild(script);
    }

    function renderGallery(mediaItems, titleText, activeLang) {
        if (!pdpMediaStream) return;
        const en = activeLang === 'en';
        const items = [...mediaItems].sort((a, b) => (a.type === '3d') - (b.type === '3d'));
        const many = items.length > 1;

        pdpMediaStream.innerHTML = `
            <div class="pdp-thumbs${many ? '' : ' hidden'}"></div>
            <div class="pdp-stage">
                <div class="pdp-track"></div>
                <button type="button" class="pdp-arrow prev${many ? '' : ' hidden'}" aria-label="${en ? 'Previous photo' : 'Předchozí fotka'}">‹</button>
                <button type="button" class="pdp-arrow next${many ? '' : ' hidden'}" aria-label="${en ? 'Next photo' : 'Další fotka'}">›</button>
            </div>
        `;

        const thumbs = pdpMediaStream.querySelector('.pdp-thumbs');
        const track = pdpMediaStream.querySelector('.pdp-track');
        const currentIndex = () => Math.round(track.scrollLeft / (track.clientWidth || 1));
        const goTo = index => {
            const target = (index + items.length) % items.length;
            track.scrollTo({ left: target * track.clientWidth, behavior: 'smooth' });
        };
        const markActive = index => {
            Array.from(thumbs.children).forEach((thumb, i) => thumb.classList.toggle('active', i === index));

            const active = thumbs.children[index];
            if (!active) return;
            const item = active.getBoundingClientRect();
            const box = thumbs.getBoundingClientRect();
            thumbs.scrollBy(
                Math.min(0, item.left - box.left) + Math.max(0, item.right - box.right),
                Math.min(0, item.top - box.top) + Math.max(0, item.bottom - box.bottom)
            );
        };

        items.forEach((item, index) => {
            const slide = document.createElement('div');
            slide.className = 'pdp-slide';

            const thumb = document.createElement('button');
            thumb.type = 'button';
            thumb.className = 'pdp-thumb';
            thumb.setAttribute('aria-label', `${titleText} ${index + 1}`);
            thumb.addEventListener('click', () => goTo(index));

            if (item.type === '3d') {
                if (!item.isEmbed) loadModelViewer();
                slide.innerHTML = item.isEmbed
                    ? `<iframe src="${item.src}" title="${titleText} 3D" loading="lazy" allow="autoplay; fullscreen; xr-spatial-tracking" allowfullscreen></iframe>`
                    : `<model-viewer src="${item.src}" alt="${titleText} 3D" camera-controls auto-rotate shadow-intensity="1" touch-action="pan-y"></model-viewer>`;
                thumb.textContent = '3D';
            } else {
                slide.classList.add('is-image');
                slide.innerHTML = `<img src="${item.src}" alt="${titleText}" decoding="async"${index ? ' loading="lazy"' : ''}>`;
                slide.addEventListener('click', () => openLightboxAt(item.src));
                thumb.innerHTML = `<img src="${item.src}" alt="" loading="lazy" decoding="async">`;
            }

            track.appendChild(slide);
            thumbs.appendChild(thumb);
        });

        pdpMediaStream.querySelector('.pdp-arrow.prev').addEventListener('click', () => goTo(currentIndex() - 1));
        pdpMediaStream.querySelector('.pdp-arrow.next').addEventListener('click', () => goTo(currentIndex() + 1));
        track.addEventListener('scroll', () => markActive(currentIndex()), { passive: true });
        markActive(0);
    }

    function renderRelatedProducts(currentProduct, activeLang) {
        if (!pdpRelatedSection || !pdpRelatedGrid) return;

        const others = productsData.filter(p => String(p.id) !== String(currentProduct.id));
        if (others.length === 0) {
            pdpRelatedSection.classList.add('hidden');
            return;
        }

        const sameCategory = others.filter(p => (p.category || '').toLowerCase() === (currentProduct.category || '').toLowerCase());
        const diffCategory = others.filter(p => (p.category || '').toLowerCase() !== (currentProduct.category || '').toLowerCase());
        const recommended = [...sameCategory, ...diffCategory].slice(0, 4);

        pdpRelatedSection.classList.remove('hidden');
        if (pdpRelatedTitle) {
            pdpRelatedTitle.textContent = activeLang === 'en' ? 'You might also like' : 'Další doporučené';
        }

        pdpRelatedGrid.innerHTML = '';
        recommended.forEach(item => {
            pdpRelatedGrid.appendChild(createProductCardElement(item, activeLang));
        });
    }

    function openProductDetail(product, pushHistory = true) {
        if (!catalogView || !detailView) return;

        const activeLang = getActiveLang();
        const cleanPrice = parseSafeNumber(product.price, 0);
        const cleanEurPrice = parseSafeNumber(product.eurPrice, Math.round(cleanPrice / 25));

        const orderButton = document.getElementById('modal-order-btn');
        if (orderButton) orderButton.href = `objednavka.html?product=${encodeURIComponent(product.id)}`;
        const isService = product.type === 'service';
        const orderText = document.getElementById('modal-order-text');
        if (orderText) orderText.textContent = (isService ? orderTexts.service : orderTexts.goods) || '';

        const mainPriceToUse = getProductActivePrice(product, activeLang);
        const secondaryPriceToUse = activeLang === 'en' ? cleanPrice : cleanEurPrice;
        const secondaryCurrency = activeLang === 'en' ? 'CZK' : 'EUR';

        const titleText = product.title || 'Detail produktu';
        const catLabel = (product.categoryLabel || product.category || 'FPV').toUpperCase();

        if (pdpBackLabel) {
            pdpBackLabel.textContent = activeLang === 'en' ? 'Back to catalog' : 'Zpět do katalogu';
        }
        if (pdpBreadcrumb) {
            pdpBreadcrumb.textContent = `E-SHOP / ${catLabel} / ${titleText}`;
        }
        if (pdpStockPill) {
            pdpStockPill.textContent = isService
                ? (activeLang === 'en' ? 'SERVICE' : 'SLUŽBA')
                : (activeLang === 'en' ? 'READY TO FLY' : 'K MÁNÍ');
        }

        const mediaItems = buildProductMediaItems(product);
        currentLightboxImages = mediaItems.filter(m => m.type === 'image').map(m => m.src);
        renderGallery(mediaItems, titleText, activeLang);

        document.getElementById('modal-category').textContent = `${catLabel} //`;
        document.getElementById('modal-title').textContent = titleText;

        const formattedPrice = mainPriceToUse.toLocaleString('cs-CZ');
        const formattedSecondaryPrice = secondaryPriceToUse.toLocaleString('cs-CZ');
        document.getElementById('modal-price').innerHTML = `${formattedPrice} ${currencyTextGlobal} <span class="price-eur">/ ${formattedSecondaryPrice} ${secondaryCurrency}</span>`;

        const rawDesc = (activeLang === 'en' && product.descriptionEn) ? product.descriptionEn : product.description;
        document.getElementById('modal-description').textContent = String(rawDesc || '').trim();
        const descBlock = document.getElementById('pdp-desc-block');
        if (descBlock) descBlock.classList.toggle('hidden', !String(rawDesc || '').trim());

        const specsList = document.getElementById('modal-specs');
        specsList.innerHTML = '';
        const specEntries = (product.specs && typeof product.specs === 'object') ? Object.entries(product.specs) : [];

        if (specEntries.length > 0) {
            if (pdpSpecsBlock) pdpSpecsBlock.classList.remove('hidden');
            specEntries.forEach(([k, v]) => {
                const li = document.createElement('li');
                li.innerHTML = `
                    <span class="spec-name">${k}</span>
                    <span class="spec-dots"></span>
                    <span class="spec-val">${v}</span>
                `;
                specsList.appendChild(li);
            });
        } else if (pdpSpecsBlock) {
            pdpSpecsBlock.classList.add('hidden');
        }

        renderRelatedProducts(product, activeLang);

        catalogView.classList.add('hidden');
        detailView.classList.remove('hidden');

        if (pushHistory && product.id) {
            const url = new URL(window.location.href);
            url.searchParams.set('product', product.id);
            window.history.pushState({ productId: product.id }, '', url);
        }

        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    function closeProductDetail(pushHistory = true) {
        if (!catalogView || !detailView) return;
        closeLightbox();
        detailView.classList.add('hidden');
        catalogView.classList.remove('hidden');

        if (pushHistory) {
            const url = new URL(window.location.href);
            url.searchParams.delete('product');
            window.history.pushState({}, '', url);
        }

        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    if (pdpBackBtn) {
        pdpBackBtn.addEventListener('click', () => closeProductDetail(true));
    }

    window.addEventListener('popstate', () => {
        const urlParams = new URLSearchParams(window.location.search);
        const prodId = urlParams.get('product');
        if (prodId) {
            const found = productsData.find(p => String(p.id) === String(prodId));
            if (found) {
                openProductDetail(found, false);
                return;
            }
        }
        closeProductDetail(false);
    });

    document.addEventListener('keydown', (e) => {
        if (lightbox && lightbox.classList.contains('active')) {
            if (e.key === 'Escape') {
                closeLightbox();
                return;
            }
            if (e.key === 'ArrowLeft') {
                updateLightboxSlide(currentLightboxIndex - 1);
                return;
            }
            if (e.key === 'ArrowRight') {
                updateLightboxSlide(currentLightboxIndex + 1);
                return;
            }
        }
    });

    // ==========================================================================
    // 7. ŘAZENÍ
    // ==========================================================================
    const customDropdown = document.getElementById('tech-custom-dropdown');
    const dropdownToggle = customDropdown ? customDropdown.querySelector('.tech-dropdown-toggle') : null;
    const dropdownMenuOptions = customDropdown ? customDropdown.querySelectorAll('.tech-dropdown-menu li') : [];
    const currentSortSpan = customDropdown ? customDropdown.querySelector('.current-sort') : null;

    if (dropdownToggle && customDropdown) {
        dropdownToggle.addEventListener('click', (e) => {
            e.stopPropagation();
            customDropdown.classList.toggle('dropdown-open');
        });
    }

    document.addEventListener('click', (e) => {
        if (customDropdown && !customDropdown.contains(e.target)) {
            customDropdown.classList.remove('dropdown-open');
        }
    });

    dropdownMenuOptions.forEach(option => {
        option.addEventListener('click', () => {
            const sortBy = option.getAttribute('data-value');
            if (currentSortSpan) currentSortSpan.textContent = option.textContent;
            dropdownMenuOptions.forEach(li => li.classList.remove('active'));
            option.classList.add('active');
            customDropdown.classList.remove('dropdown-open');

            sortProducts(sortBy);
        });
    });

    function sortProducts(sortBy) {
        if (!productGrid) return;
        const cards = Array.from(productGrid.querySelectorAll('.tech-card'));

        if (sortBy === 'price-asc') {
            cards.sort((a, b) => parseSafeNumber(a.getAttribute('data-price')) - parseSafeNumber(b.getAttribute('data-price')));
        } else if (sortBy === 'price-desc') {
            cards.sort((a, b) => parseSafeNumber(b.getAttribute('data-price')) - parseSafeNumber(a.getAttribute('data-price')));
        } else {
            cards.sort((a, b) => parseSafeNumber(a.getAttribute('data-id')) - parseSafeNumber(b.getAttribute('data-id')));
        }

        cards.forEach(card => productGrid.appendChild(card));
    }

    stockCheckboxes.forEach(cb => cb.addEventListener('change', updateShop));

    fetchAllShopData();
});
