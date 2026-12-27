import buildAssetManifest from "virtual:asset-manifest";

document.addEventListener("DOMContentLoaded", () => {
    let allWatchfaces = [];
    let watchfaceData = [];
    let categoriesData = [];
    let activeFilter = "all";

    const siteHeader = document.getElementById("site-header");
    const gridContainer = document.getElementById("watchface-grid");
    const filterContainer = document.getElementById("model-filters");
    const backToTopBtn = document.getElementById("back-to-top");
    const floatingBackToTopBtn = document.getElementById("floating-back-to-top");
    const menuToggle = document.getElementById("menu-toggle");
    const mobileMenu = document.getElementById("mobile-menu");

    // --- HEADER & FLOATING TOP BUTTON SCROLL STATE ---
    function updateHeaderState() {
        if (siteHeader) {
            siteHeader.classList.toggle("scrolled", window.scrollY > 16);
        }
        if (floatingBackToTopBtn) {
            floatingBackToTopBtn.classList.toggle("visible", window.scrollY > 280);
        }
    }
    updateHeaderState();
    window.addEventListener("scroll", updateHeaderState, { passive: true });

    // --- MOBILE HAMBURGER MENU ---
    function setMobileMenuOpen(isOpen) {
        if (!menuToggle || !mobileMenu) return;
        menuToggle.setAttribute("aria-expanded", String(isOpen));
        mobileMenu.classList.toggle("open", isOpen);
        mobileMenu.hidden = !isOpen;
    }

    if (menuToggle && mobileMenu) {
        menuToggle.addEventListener("click", (e) => {
            e.stopPropagation();
            const isCurrentlyOpen = menuToggle.getAttribute("aria-expanded") === "true";
            setMobileMenuOpen(!isCurrentlyOpen);
        });

        mobileMenu.addEventListener("click", (e) => {
            if (e.target.closest("a")) {
                setMobileMenuOpen(false);
            }
        });

        document.addEventListener("click", (e) => {
            if (
                menuToggle.getAttribute("aria-expanded") === "true" &&
                !e.target.closest("#site-header")
            ) {
                setMobileMenuOpen(false);
            }
        });

        document.addEventListener("keydown", (e) => {
            if (e.key === "Escape" && menuToggle.getAttribute("aria-expanded") === "true") {
                setMobileMenuOpen(false);
            }
        });

        window.addEventListener("resize", () => {
            if (window.innerWidth > 768 && menuToggle.getAttribute("aria-expanded") === "true") {
                setMobileMenuOpen(false);
            }
        });
    }

    // --- SCROLL TO TOP ---
    function scrollToTop(e) {
        if (e) e.preventDefault();
        setMobileMenuOpen(false);
        window.scrollTo({
            top: 0,
            behavior: "smooth"
        });
    }

    if (backToTopBtn) backToTopBtn.addEventListener("click", scrollToTop);
    if (floatingBackToTopBtn) floatingBackToTopBtn.addEventListener("click", scrollToTop);

    // --- ANIMATION ENGINE VARIABLES ---
    let currentX = 0;
    let targetX = 0;
    let isPaused = false;
    let isCentering = false;
    let groupWidth = 0;
    let animationId;
    let lastTime = 0;

    const marqueeSpeed = 155;

    // --- SHUFFLE & SORT LOGIC ---
    function shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
    }

    function normalizeTitle(title) {
        return (title || "").trim().toLowerCase();
    }

    function getTitleFamily(title) {
        const normalized = normalizeTitle(title);
        if (!normalized) return "";
        return normalized.split(/[\s-]+/)[0];
    }

    function circularDistance(indexA, indexB, total) {
        const diff = Math.abs(indexA - indexB);
        return Math.min(diff, total - diff);
    }

    function getPairConflictScore(a, b, checkCategory) {
        let score = 0;
        const titleA = normalizeTitle(a.title);
        const titleB = normalizeTitle(b.title);
        if (titleA && titleA === titleB) {
            score += 100;
        }

        const familyA = getTitleFamily(a.title);
        const familyB = getTitleFamily(b.title);
        if (familyA && familyA === familyB) {
            score += 10;
        }

        if (checkCategory && a.category && a.category === b.category) {
            score += 5;
        }

        return score;
    }

    function getTotalCircularConflictScore(list, checkCategory) {
        const n = list.length;
        if (n <= 1) return 0;

        let totalScore = 0;
        for (let i = 0; i < n; i++) {
            totalScore += getPairConflictScore(list[i], list[(i + 1) % n], checkCategory);
        }
        return totalScore;
    }

    // Repairs any remaining adjacent conflicts (including the marquee wrap-around seam):
    // same watchface title, same watchface family (e.g. Zenith Core / Zenith Alt),
    // and same watch model (when multiple models are present).
    function resolveCircularConflicts(list) {
        const n = list.length;
        if (n <= 2) return list;

        const distinctCategories = new Set(list.map(wf => wf.category || "default"));
        const checkCategory = distinctCategories.size > 1;

        let currentScore = getTotalCircularConflictScore(list, checkCategory);
        if (currentScore === 0) return list;

        const maxPasses = n * 4;
        for (let pass = 0; pass < maxPasses && currentScore > 0; pass++) {
            // Find the worst conflicting adjacent pair (including wrap-around)
            let worstIndex = -1;
            let worstPairScore = 0;

            for (let i = 0; i < n; i++) {
                const pairScore = getPairConflictScore(list[i], list[(i + 1) % n], checkCategory);
                if (pairScore > worstPairScore) {
                    worstPairScore = pairScore;
                    worstIndex = i;
                }
            }

            if (worstIndex === -1) break;

            const targets = [worstIndex, (worstIndex + 1) % n];
            let improved = false;

            for (const targetIndex of targets) {
                const candidateIndices = [];
                for (let j = 0; j < n; j++) {
                    if (j !== targetIndex) candidateIndices.push(j);
                }
                shuffleArray(candidateIndices);

                let bestSwapIndex = -1;
                let bestScore = currentScore;

                for (const j of candidateIndices) {
                    [list[targetIndex], list[j]] = [list[j], list[targetIndex]];
                    const candidateScore = getTotalCircularConflictScore(list, checkCategory);
                    [list[targetIndex], list[j]] = [list[j], list[targetIndex]];

                    if (candidateScore < bestScore) {
                        bestScore = candidateScore;
                        bestSwapIndex = j;
                        if (bestScore === 0) break;
                    }
                }

                if (bestSwapIndex !== -1) {
                    [list[targetIndex], list[bestSwapIndex]] = [list[bestSwapIndex], list[targetIndex]];
                    currentScore = bestScore;
                    improved = true;
                    break;
                }
            }

            if (!improved) break;
        }

        return list;
    }

    function getMinCircularDistance(index, seenIndices, total) {
        if (!seenIndices || seenIndices.length === 0) return Infinity;
        let minDistance = Infinity;
        for (const pos of seenIndices) {
            const dist = circularDistance(index, pos, total);
            if (dist < minDistance) minDistance = dist;
        }
        return minDistance;
    }

    // Groups watchfaces by model, shuffles them, spaces categories evenly across the list
    // (including the wrap-around seam), and spreads identical/related watchface titles
    // as far apart as possible.
    function randomizeWatchfaces(data) {
        if (!Array.isArray(data) || data.length === 0) return [];

        const groupsMap = {};
        data.forEach(wf => {
            const key = wf.category || "default";
            if (!groupsMap[key]) groupsMap[key] = [];
            groupsMap[key].push(wf);
        });

        const buckets = Object.keys(groupsMap).map(category => {
            const items = [...groupsMap[category]];
            shuffleArray(items);
            return {
                category,
                items,
                weight: items.length,
                currentWeight: 0
            };
        });
        shuffleArray(buckets);

        const total = data.length;
        const randomizedData = [];
        const titlePositions = new Map();
        const familyPositions = new Map();
        let firstCategory = null;
        let lastCategory = null;

        for (let i = 0; i < total; i++) {
            const remainingSlots = total - i;
            let best = null;

            for (const bucket of buckets) {
                bucket.currentWeight += bucket.weight;
            }

            const availableBuckets = buckets.filter(b => b.items.length > 0);
            if (availableBuckets.length === 0) break;

            // If we're on the second-to-last slot and the first category has 1 item left,
            // place it now (if not adjacent to itself) so it won't wrap around onto index 0.
            if (remainingSlots === 2 && firstCategory && firstCategory !== lastCategory) {
                const firstBucket = availableBuckets.find(
                    b => b.category === firstCategory && b.items.length === 1
                );
                if (firstBucket && availableBuckets.length > 1) {
                    best = firstBucket;
                }
            }

            if (!best) {
                let candidates = availableBuckets.filter(b => b.category !== lastCategory);
                if (candidates.length === 0) candidates = availableBuckets;

                if (remainingSlots === 1 && firstCategory) {
                    const nonWrapCandidates = candidates.filter(b => b.category !== firstCategory);
                    if (nonWrapCandidates.length > 0) candidates = nonWrapCandidates;
                }

                for (const bucket of candidates) {
                    if (!best || bucket.currentWeight > best.currentWeight) {
                        best = bucket;
                    }
                }
            }

            // Pick the item from the chosen category that maximizes circular distance
            // from any already-placed watchface with the same title or title family.
            let bestItemIndex = 0;
            let bestTitleDist = -1;
            let bestFamilyDist = -1;

            for (let idx = 0; idx < best.items.length; idx++) {
                const candidate = best.items[idx];
                const titleKey = normalizeTitle(candidate.title);
                const familyKey = getTitleFamily(candidate.title);

                const titleDist = getMinCircularDistance(i, titleKey ? titlePositions.get(titleKey) : null, total);
                const familyDist = getMinCircularDistance(i, familyKey ? familyPositions.get(familyKey) : null, total);

                const isBetter =
                    (titleDist > 1 && bestTitleDist <= 1) ||
                    ((titleDist > 1) === (bestTitleDist > 1) && familyDist > 1 && bestFamilyDist <= 1) ||
                    ((titleDist > 1) === (bestTitleDist > 1) &&
                        (familyDist > 1) === (bestFamilyDist > 1) &&
                        (Math.min(titleDist, familyDist) > Math.min(bestTitleDist, bestFamilyDist) ||
                            (Math.min(titleDist, familyDist) === Math.min(bestTitleDist, bestFamilyDist) &&
                                (titleDist > bestTitleDist ||
                                    (titleDist === bestTitleDist && familyDist > bestFamilyDist)))));

                if (isBetter) {
                    bestTitleDist = titleDist;
                    bestFamilyDist = familyDist;
                    bestItemIndex = idx;
                    if (titleDist === Infinity && familyDist === Infinity) break;
                }
            }

            const [chosen] = best.items.splice(bestItemIndex, 1);
            const chosenTitle = normalizeTitle(chosen.title);
            const chosenFamily = getTitleFamily(chosen.title);

            if (chosenTitle) {
                if (!titlePositions.has(chosenTitle)) titlePositions.set(chosenTitle, []);
                titlePositions.get(chosenTitle).push(i);
            }
            if (chosenFamily) {
                if (!familyPositions.has(chosenFamily)) familyPositions.set(chosenFamily, []);
                familyPositions.get(chosenFamily).push(i);
            }

            best.currentWeight -= total;
            if (firstCategory === null) firstCategory = best.category;
            lastCategory = best.category;
            randomizedData.push(chosen);
        }

        return resolveCircularConflicts(randomizedData);
    }

    function getWatchShape(categoryId) {
        return categoryId === "amazfit-activemax" ? "round" : "square";
    }

    let itemsHTML = "";
    const baseUrl = import.meta.env.BASE_URL;
    const versionQuery = buildAssetManifest?.version ? `?v=${buildAssetManifest.version}` : "";
    let imageHashes = { ...(buildAssetManifest?.images || {}) };

    function resolveImageSrc(rawImage) {
        if (!rawImage) return "";
        if (/^(https?:)?\/\//.test(rawImage)) return rawImage;

        const [cleanPath, existingQuery] = rawImage.split("?");
        const normalizedKey = cleanPath
            .replace(/^\/+/, "")
            .replace(/^images\//, "");

        const srcPath = rawImage.startsWith("/")
            ? cleanPath
            : `${baseUrl}images/${normalizedKey}`;

        const hash = imageHashes[normalizedKey];
        if (!hash) {
            return existingQuery ? `${srcPath}?${existingQuery}` : srcPath;
        }

        const query = existingQuery ? `${existingQuery}&v=${hash}` : `v=${hash}`;
        return `${srcPath}?${query}`;
    }

    // --- FILTER PILLS ---
    function renderFilters() {
        if (!filterContainer || !categoriesData.length) return;

        const categoryButtons = categoriesData
            .map(cat => `
                <button type="button" class="filter-pill" data-filter="${cat.id}" role="tab" aria-selected="false">
                    ${cat.name}
                </button>
            `)
            .join("");

        filterContainer.innerHTML = `
            <button type="button" class="filter-pill active" data-filter="all" role="tab" aria-selected="true">
                All Models
            </button>
            ${categoryButtons}
        `;

        filterContainer.addEventListener("click", (e) => {
            const btn = e.target.closest(".filter-pill");
            if (!btn) return;

            const nextFilter = btn.dataset.filter || "all";
            if (nextFilter === activeFilter) return;

            activeFilter = nextFilter;

            filterContainer.querySelectorAll(".filter-pill").forEach(pill => {
                const isSelected = pill === btn;
                pill.classList.toggle("active", isSelected);
                pill.setAttribute("aria-selected", String(isSelected));
            });

            applyFilterAndRender();
        });
    }

    function applyFilterAndRender() {
        isPaused = false;
        isCentering = false;
        groupWidth = 0;

        if (activeFilter === "all") {
            watchfaceData = [...allWatchfaces];
        } else {
            watchfaceData = resolveCircularConflicts(
                allWatchfaces.filter(wf => wf.category === activeFilter)
            );
        }

        renderApp();
    }

    // --- FETCH JSON FILES & LIVE ASSET HASHES ---
    Promise.all([
        fetch(`${baseUrl}watches.json${versionQuery}`, { cache: "no-cache" }).then(res => res.json()),
        fetch(`${baseUrl}watchfaces.json${versionQuery}`, { cache: "no-cache" }).then(res => res.json()),
        fetch(`${baseUrl}asset-hashes.json${versionQuery}`, { cache: "no-cache" })
            .then(res => (res.ok ? res.json() : null))
            .catch(() => null)
    ])
    .then(([categories, watchfaces, liveManifest]) => {
        if (liveManifest?.images) {
            imageHashes = { ...imageHashes, ...liveManifest.images };
        }
        categoriesData = Array.isArray(categories) ? categories : [];
        allWatchfaces = randomizeWatchfaces(watchfaces);
        renderFilters();
        applyFilterAndRender();
    })
    .catch(error => console.error('Error loading data:', error));

    // --- CORE LOGIC ---
    function renderApp() {
        const carouselContainer = gridContainer?.closest(".carousel-container");

        if (!watchfaceData.length) {
            if (animationId) cancelAnimationFrame(animationId);
            gridContainer.innerHTML = "";
            if (carouselContainer) carouselContainer.style.display = "none";
            return;
        }

        if (carouselContainer) carouselContainer.style.display = "";

        itemsHTML = watchfaceData.map((wf, index) => {
            const buttonLink = (wf.isFree ? wf.amazfacesLink : wf.premiumLink) || wf.premiumLink || wf.amazfacesLink || "#";
            const buttonLabel = wf.isFree ? "Download Free" : "Get Premium";
            const buttonText = wf.isFree
                ? '<i class="fa-solid fa-download"></i>'
                : '<i class="fa-solid fa-cart-shopping"></i>';
            const buttonClass = wf.isFree ? 'premium-btn free' : 'premium-btn';
            const tierClass = wf.isFree ? 'tier-tag free' : 'tier-tag premium';
            const tierLabel = wf.isFree ? 'Free' : 'Premium';
            const shape = getWatchShape(wf.category);
            const features = Array.isArray(wf.features) ? wf.features : [];
            const rawImage = wf.image || "";
            const imageSrc = resolveImageSrc(rawImage);

            const watchModel = categoriesData.find(cat => cat.id === wf.category)?.name || wf.category || "";

            return `
            <div class="wf-card" data-category="${wf.category || ""}" data-shape="${shape}" data-card-index="${index}">
                <div class="watch-stage">
                    <div class="watch-frame">
                        <div class="card-image loading">
                            <img src="${imageSrc}" alt="${wf.title || "Watchface"}" loading="lazy" decoding="async" onload="this.parentElement.classList.remove('loading')" onerror="this.parentElement.classList.remove('loading')">
                            
                            <div class="wf-drawer">
                                <ul>
                                    ${features.map(feature => `<li>${feature}</li>`).join('')}
                                </ul>
                                <a href="${buttonLink}" target="_blank" rel="noopener noreferrer" class="${buttonClass}" aria-label="${buttonLabel}" title="${buttonLabel}">
                                    ${buttonText}
                                </a>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div class="card-content clickable-area">
                    <h3>${wf.title || ""}</h3>
                    <div class="card-meta">
                        <span class="model-tag">${watchModel}</span>
                        <span class="${tierClass}">${tierLabel}</span>
                    </div>
                </div>
            </div>
            `;
        }).join('');

        // Estimate initial clone count so even 1 watchface fills wide screens cleanly
        const minCardSlotWidth = 260;
        const estimatedGroupWidth = Math.max(minCardSlotWidth, watchfaceData.length * minCardSlotWidth);
        const initialGroupCount = Math.max(3, Math.ceil(window.innerWidth / estimatedGroupWidth) + 2);

        gridContainer.innerHTML = Array.from(
            { length: initialGroupCount },
            () => `<div class="marquee-group">${itemsHTML}</div>`
        ).join('');

        requestAnimationFrame(() => {
            updateDimensions();
            currentX = -groupWidth;
            targetX = currentX;
            gridContainer.style.transform = `translateX(${currentX}px)`;
            startMarquee();
        });
    }

    function updateDimensions() {
        const group = gridContainer.querySelector('.marquee-group');
        if (!group) return;

        const prevGroupWidth = groupWidth;
        const measuredWidth = group.offsetWidth;
        if (measuredWidth <= 0) return;

        groupWidth = measuredWidth;

        // Keep relative scroll position steady if card widths change across breakpoints
        if (prevGroupWidth > 0 && prevGroupWidth !== groupWidth) {
            const ratio = groupWidth / prevGroupWidth;
            currentX *= ratio;
            targetX *= ratio;
        }

        // Dynamically append more cloned groups if the viewport outgrows the current buffer
        const requiredGroups = Math.max(3, Math.ceil(window.innerWidth / groupWidth) + 2);
        const currentGroups = gridContainer.querySelectorAll('.marquee-group').length;
        if (currentGroups < requiredGroups && itemsHTML) {
            const extraGroupsHTML = Array.from(
                { length: requiredGroups - currentGroups },
                () => `<div class="marquee-group">${itemsHTML}</div>`
            ).join('');
            gridContainer.insertAdjacentHTML('beforeend', extraGroupsHTML);
        }
    }
    window.addEventListener('resize', updateDimensions);

    function shiftOpenDrawer(groupDelta) {
        const openDrawer = gridContainer.querySelector('.wf-drawer.open');
        if (!openDrawer) return;

        const card = openDrawer.closest('.wf-card');
        const group = openDrawer.closest('.marquee-group');
        if (!card || !group) return;

        const groups = Array.from(gridContainer.querySelectorAll('.marquee-group'));
        const groupIndex = groups.indexOf(group);
        const targetGroup = groups[groupIndex + groupDelta];
        if (!targetGroup) return;

        const cardIndex = card.dataset.cardIndex;
        const replacementDrawer = targetGroup.querySelector(`.wf-card[data-card-index="${cardIndex}"] .wf-drawer`);
        if (replacementDrawer) {
            openDrawer.classList.remove('open');
            replacementDrawer.classList.add('open');
        }
    }

    // --- JS DELTA-TIME ANIMATION ENGINE ---
    function startMarquee() {
        if (animationId) cancelAnimationFrame(animationId);
        lastTime = performance.now();

        function loop(currentTime) {
            const dt = currentTime - lastTime;
            lastTime = currentTime;
            const safeDt = Math.min(dt, 50);

            if (!isPaused && !isCentering) {
                currentX -= (marqueeSpeed * safeDt) / 1000;
                targetX = currentX;
            } else if (isCentering) {
                currentX += (targetX - currentX) * 0.1;
                if (Math.abs(targetX - currentX) < 0.5) {
                    currentX = targetX;
                    isCentering = false;
                }
            }

            if (groupWidth > 0) {
                while (currentX <= -(groupWidth * 2)) {
                    currentX += groupWidth;
                    targetX += groupWidth;
                    shiftOpenDrawer(-1);
                }
                while (currentX >= 0) {
                    currentX -= groupWidth;
                    targetX -= groupWidth;
                    shiftOpenDrawer(1);
                }
            }

            gridContainer.style.transform = `translateX(${currentX}px)`;
            animationId = requestAnimationFrame(loop);
        }
        animationId = requestAnimationFrame(loop);
    }

    // --- EVENT LISTENERS (DRAWER CONTROLS) ---
    gridContainer.addEventListener("click", (e) => {
        const clickedOverlay = e.target.closest(".wf-drawer");
        const clickedLink = e.target.closest("a");

        if (clickedOverlay && !clickedLink) {
            clickedOverlay.classList.remove("open");
            checkDrawerState();
            return;
        }

        if (clickedLink) return;

        const currentCard = e.target.closest(".wf-card");
        if (!currentCard) return;

        const currentDrawer = currentCard.querySelector(".wf-drawer");

        const allOpenDrawers = gridContainer.querySelectorAll(".wf-drawer.open");
        allOpenDrawers.forEach(drawer => {
            if (drawer !== currentDrawer) {
                drawer.classList.remove("open");
            }
        });

        if (currentDrawer) {
            const isOpen = currentDrawer.classList.toggle("open");
            if (isOpen) {
                isPaused = true;

                if (window.innerWidth <= 768) {
                    const rect = currentCard.getBoundingClientRect();
                    const cardCenter = rect.left + (rect.width / 2);
                    const screenCenter = window.innerWidth / 2;
                    const offset = screenCenter - cardCenter;

                    targetX = currentX + offset;
                    isCentering = true;
                }
            } else {
                checkDrawerState();
            }
        }
    });

    gridContainer.addEventListener("mouseover", (e) => {
        if (e.target.closest(".wf-card") && window.matchMedia("(hover: hover)").matches) {
            isPaused = true;
        }
    });

    gridContainer.addEventListener("mouseout", (e) => {
        const currentCard = e.target.closest(".wf-card");
        if (currentCard) {
            if (!currentCard.contains(e.relatedTarget)) {
                const openDrawer = currentCard.querySelector(".wf-drawer.open");
                if (openDrawer) {
                    openDrawer.classList.remove("open");
                }
                checkDrawerState();
            }
        }
    });

    document.addEventListener("click", (e) => {
        if (!e.target.closest(".watchface-grid")) {
            const allOpenDrawers = gridContainer.querySelectorAll(".wf-drawer.open");
            if (allOpenDrawers.length > 0) {
                allOpenDrawers.forEach(drawer => drawer.classList.remove("open"));
                checkDrawerState();
            }
        }
    });

    function checkDrawerState() {
        const openDrawer = gridContainer.querySelector(".wf-drawer.open");

        if (openDrawer) {
            isPaused = true;
        } else {
            const isHoveringCard = gridContainer.querySelector(".wf-card:hover");
            if (isHoveringCard && window.matchMedia("(hover: hover)").matches) {
                isPaused = true;
            } else {
                isPaused = false;
                isCentering = false;
                targetX = currentX;
            }
        }
    }
});
