document.addEventListener('DOMContentLoaded', () => {

    let productsData = [];
    let baseSubtitleText = "";
    let filterBtnHide = "Skrýt filtry";
    let filterBtnShow = "Zobrazit filtry";
    let currencyTextGlobal = "Kč";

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

    // Sestaví média produktu v přesném pořadí:
    // 1. 3D model (pokud je vyplněný)
    // 2. Hlavní náhledová fotka (product.image)
    // 3. Další fotky z pole (product.images)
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
        items.push({ type: 'image', src: mainImgSrc });
        seenImages.add(mainImgSrc);

        if (Array.isArray(product.images)) {
            product.images.forEach(entry => {
                const raw = typeof entry === 'string' ? entry : entry?.image;
                if (raw) {
                    const resolved = resolveAssetPath(raw, 'img');
                    if (!seenImages.has(resolved)) {
                        items.push({ type: 'image', src: resolved });
                        seenImages.add(resolved);
                    }
                }
            });
        }

        return items;
    }

    // ==========================================================================
    // DYNAMICKÉ VYKRESLENÍ KATEGORIÍ DO FILTRU (VČETNĚ VOLBY "VŠECHNY")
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
    // 1. DYNAMICKÉ NAČTENÍ Z E-SHOP.JSON (S PODPOROU JAZYKŮ A MĚN)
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
                if (shopData.modalSpecsHeading && document.getElementById('modal-specs-heading')) {
                    document.getElementById('modal-specs-heading').textContent = shopData.modalSpecsHeading;
                }
                if (shopData.modalButtonText && document.getElementById('modal-btn-text')) {
                    document.getElementById('modal-btn-text').textContent = shopData.modalButtonText;
                }

                productsData = shopData.products || [];
                initShop();
            }
        } catch (err) {
            console.error('Chyba při načítání e-shop JSON dat:', err);
        }
    }

    // ==========================================================================
    // 2. GENERÁTOR KARET PRODUKTŮ DO GRIDU
    // ==========================================================================
    function renderProducts(items) {
        if (!productGrid) return;
        productGrid.innerHTML = '';

        const activeLang = getActiveLang();

        if (!items || items.length === 0) {
            productGrid.innerHTML = `<p style="color: #666; padding: 40px 0;">${activeLang === 'en' ? 'No products match the selected filters.' : 'Žádné produkty neodpovídají zvoleným filtrům.'}</p>`;
            return;
        }

        items.forEach(product => {
            const card = document.createElement('div');
            card.className = 'tech-card';
            
            const cleanPrice = parseSafeNumber(product.price, 0);
            const cleanEurPrice = parseSafeNumber(product.eurPrice, Math.round(cleanPrice / 25));

            const mainPriceToUse = getProductActivePrice(product, activeLang);
            const secondaryPriceToUse = activeLang === 'en' ? cleanPrice : cleanEurPrice;
            const secondaryCurrency = activeLang === 'en' ? 'CZK' : 'EUR';

            card.setAttribute('data-price', mainPriceToUse);
            card.setAttribute('data-category', (product.category || '').toLowerCase().trim());
            card.setAttribute('data-stock', product.stock || 'skladem');
            card.setAttribute('data-id', product.id || Date.now());

            const formattedPrice = mainPriceToUse.toLocaleString('cs-CZ');
            const formattedSecondaryPrice = secondaryPriceToUse.toLocaleString('cs-CZ');
            const imagePath = resolveAssetPath(product.image || 'img/drone.png', 'img');
            const tagText = product.tag || product.categoryLabel || 'FPV Spec';

            card.innerHTML = `
                <div class="tech-img-wrapper">
                    <img src="${imagePath}" alt="${product.title || 'Produkt'}" loading="lazy">
                    <div class="tech-card-overlay"><span>${activeLang === 'en' ? 'View specification' : 'Zobrazit specifikaci'}</span></div>
                </div>
                <div class="tech-card-meta">
                    <div class="tech-card-row">
                        <span class="tech-spec-tag">${tagText}</span>
                        <span class="tech-card-price">${formattedPrice} ${currencyTextGlobal} <span class="card-price-eur">/ ${formattedSecondaryPrice} ${secondaryCurrency}</span></span>
                    </div>
                    <h3 class="tech-card-title">${product.title || 'Bez názvu'}</h3>
                </div>
            `;

            card.addEventListener('click', () => openModal(product));
            productGrid.appendChild(card);
        });
    }

    // ==========================================================================
    // 3. INICIALIZACE CENOVÉHO FILTRU (PODLE AKTIVNÍ MĚNY)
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
    // 4. BEZPEČNÁ LOGIKA FILTROVÁNÍ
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
    // 6. MODÁLNÍ OKNO + 3D MODEL + GALERIE NÁHLEDŮ + LIGHTBOX ZVĚTŠENÍ
    // ==========================================================================
    const modal = document.getElementById('product-modal');
    const modalCloseBtn = document.getElementById('modal-close-btn');
    const modalMediaBox = document.getElementById('modal-media-box');
    const modalStage = document.getElementById('modal-stage');
    const modalThumbsEl = document.getElementById('modal-thumbnails');
    const modalZoomBtn = document.getElementById('modal-zoom-btn');
    const modalZoomLabel = document.getElementById('modal-zoom-label');

    const lightbox = document.getElementById('image-lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCloseBtn = document.getElementById('lightbox-close-btn');
    const lightboxPrevBtn = document.getElementById('lightbox-prev-btn');
    const lightboxNextBtn = document.getElementById('lightbox-next-btn');
    const lightboxCounter = document.getElementById('lightbox-counter');

    let currentMediaItems = [];
    let currentMediaIndex = 0;
    let currentLightboxImages = [];
    let currentLightboxIndex = 0;
    let currentProductTitle = '';

    function getScrollbarWidth() {
        return window.innerWidth - document.documentElement.clientWidth;
    }

    function selectMediaItem(index) {
        if (!currentMediaItems.length || !modalStage) return;
        currentMediaIndex = (index + currentMediaItems.length) % currentMediaItems.length;
        const activeItem = currentMediaItems[currentMediaIndex];

        if (activeItem.type === '3d') {
            if (modalMediaBox) modalMediaBox.classList.remove('is-image');
            if (modalZoomBtn) modalZoomBtn.classList.add('hidden');

            if (activeItem.isEmbed) {
                modalStage.innerHTML = `<iframe src="${activeItem.src}" title="${currentProductTitle} 3D" allow="autoplay; fullscreen; xr-spatial-tracking" allowfullscreen></iframe>`;
            } else {
                modalStage.innerHTML = `
                    <model-viewer
                        src="${activeItem.src}"
                        alt="${currentProductTitle} 3D model"
                        camera-controls
                        auto-rotate
                        shadow-intensity="1"
                        touch-action="pan-y">
                    </model-viewer>
                `;
            }
        } else {
            if (modalMediaBox) modalMediaBox.classList.add('is-image');
            if (modalZoomBtn) modalZoomBtn.classList.remove('hidden');
            modalStage.innerHTML = `<img id="modal-img" src="${activeItem.src}" alt="${currentProductTitle}" loading="lazy">`;
        }

        if (modalThumbsEl) {
            modalThumbsEl.querySelectorAll('.tech-thumb-btn').forEach((btn, idx) => {
                btn.classList.toggle('active', idx === currentMediaIndex);
            });
        }
    }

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

    function openLightbox() {
        if (!lightbox || !currentLightboxImages.length) return;
        const activeItem = currentMediaItems[currentMediaIndex];
        if (!activeItem || activeItem.type !== 'image') return;

        const foundIdx = currentLightboxImages.indexOf(activeItem.src);
        updateLightboxSlide(foundIdx >= 0 ? foundIdx : 0);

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

    if (modalMediaBox) {
        modalMediaBox.addEventListener('click', (e) => {
            if (e.target.closest('model-viewer') || e.target.closest('iframe')) return;
            const activeItem = currentMediaItems[currentMediaIndex];
            if (activeItem && activeItem.type === 'image') {
                openLightbox();
            }
        });
    }

    if (modalZoomBtn) {
        modalZoomBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openLightbox();
        });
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

    function openModal(product) {
        if (!modal) return;

        const activeLang = getActiveLang();
        const cleanPrice = parseSafeNumber(product.price, 0);
        const cleanEurPrice = parseSafeNumber(product.eurPrice, Math.round(cleanPrice / 25));

        const mainPriceToUse = getProductActivePrice(product, activeLang);
        const secondaryPriceToUse = activeLang === 'en' ? cleanPrice : cleanEurPrice;
        const secondaryCurrency = activeLang === 'en' ? 'CZK' : 'EUR';

        currentProductTitle = product.title || 'Detail produktu';
        if (modalZoomLabel) {
            modalZoomLabel.textContent = activeLang === 'en' ? 'ZOOM' : 'ZVĚTŠIT';
        }

        // 1. pozice = 3D model (je-li zadán), 2. pozice = hlavní náhledová fotka, další = images[]
        currentMediaItems = buildProductMediaItems(product);
        currentLightboxImages = currentMediaItems.filter(m => m.type === 'image').map(m => m.src);
        currentMediaIndex = 0;

        if (modalThumbsEl) {
            modalThumbsEl.innerHTML = '';
            if (currentMediaItems.length > 1) {
                currentMediaItems.forEach((item, idx) => {
                    const thumbBtn = document.createElement('button');
                    thumbBtn.type = 'button';
                    thumbBtn.className = 'tech-thumb-btn' + (idx === 0 ? ' active' : '');

                    if (item.type === '3d') {
                        thumbBtn.setAttribute('aria-label', '3D model');
                        thumbBtn.innerHTML = `<span class="thumb-3d-badge">3D<small>MODEL</small></span>`;
                    } else {
                        thumbBtn.setAttribute('aria-label', `${activeLang === 'en' ? 'Photo' : 'Fotka'} ${idx + 1}`);
                        thumbBtn.innerHTML = `<img src="${item.src}" alt="${currentProductTitle}" loading="lazy">`;
                    }

                    thumbBtn.addEventListener('click', () => selectMediaItem(idx));
                    modalThumbsEl.appendChild(thumbBtn);
                });
            }
        }

        selectMediaItem(0);

        document.getElementById('modal-title').textContent = currentProductTitle;
        
        const catLabel = (product.categoryLabel || product.category || '').toUpperCase();
        document.getElementById('modal-category').textContent = `${catLabel} //`;
        
        const catBadge = document.getElementById('modal-category-badge');
        if (catBadge) catBadge.textContent = product.categoryLabel || product.category || 'Produkt';

        const formattedPrice = mainPriceToUse.toLocaleString('cs-CZ');
        const formattedSecondaryPrice = secondaryPriceToUse.toLocaleString('cs-CZ');
        document.getElementById('modal-price').innerHTML = `${formattedPrice} ${currencyTextGlobal} <span class="price-eur">/ ${formattedSecondaryPrice} ${secondaryCurrency}</span>`;
        
        const descriptionToUse = (activeLang === 'en' && product.descriptionEn) ? product.descriptionEn : (product.description || 'Detailní popis připravujeme.');
        document.getElementById('modal-description').textContent = descriptionToUse;

        const specsList = document.getElementById('modal-specs');
        specsList.innerHTML = '';
        if (product.specs && typeof product.specs === 'object') {
            Object.entries(product.specs).forEach(([k, v]) => {
                const li = document.createElement('li');
                li.innerHTML = `
                    <span class="spec-name">${k}</span>
                    <span class="spec-dots"></span>
                    <span class="spec-val">${v}</span>
                `;
                specsList.appendChild(li);
            });
        }

        const scrollbarWidth = getScrollbarWidth();
        document.body.style.paddingRight = `${scrollbarWidth}px`;
        document.body.style.overflow = 'hidden';

        modal.classList.add('active');
    }

    function closeModal() {
        if (!modal) return;
        closeLightbox();
        modal.classList.remove('active');
        
        setTimeout(() => {
            document.body.style.overflow = '';
            document.body.style.paddingRight = '';
        }, 200);
    }

    if (modalCloseBtn) modalCloseBtn.addEventListener('click', closeModal);
    if (modal) {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeModal();
        });
    }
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
        if (e.key === 'Escape' && modal && modal.classList.contains('active')) closeModal();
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
