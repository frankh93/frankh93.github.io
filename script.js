import buildAssetManifest from "virtual:asset-manifest";

document.addEventListener("DOMContentLoaded", () => {
    let watchfaceData = []; 
    let categoriesData = [];

    const gridContainer = document.getElementById("watchface-grid");
    const backToTopBtn = document.getElementById("back-to-top");

    // --- PRO SCROLL TO TOP ---
    if (backToTopBtn) {
        backToTopBtn.addEventListener("click", (e) => {
            e.preventDefault(); 
            window.scrollTo({
                top: 0,
                behavior: "smooth"
            });
        });
    }

    // --- ANIMATION ENGINE VARIABLES ---
    let currentX = 0;
    let targetX = 0;
    let isPaused = false;
    let isCentering = false;
    let groupWidth = 0;
    let animationId;
    let lastTime = 0; 
    
    const marqueeSpeed = 180; 

    // --- SHUFFLE & SORT LOGIC ---
    // Standard Fisher-Yates shuffle for arrays
    function shuffleArray(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [array[i], array[j]] = [array[j], array[i]];
        }
    }

    // Groups watchfaces by model, shuffles them, then spaces categories evenly
    // across the full list (even when models have different watchface counts)
    function randomizeWatchfaces(data) {
        if (!Array.isArray(data) || data.length === 0) return [];

        const groupsMap = {};
        data.forEach(wf => {
            const key = wf.category || "default";
            if (!groupsMap[key]) groupsMap[key] = [];
            groupsMap[key].push(wf);
        });

        // Shuffle items inside each category, and shuffle category order itself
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

        // Smooth weighted round-robin keeps unequal category sizes evenly spaced
        const total = data.length;
        const randomizedData = [];
        let lastCategory = null;

        for (let i = 0; i < total; i++) {
            let best = null;

            for (const bucket of buckets) {
                bucket.currentWeight += bucket.weight;
                if (bucket.items.length === 0) continue;

                if (
                    !best ||
                    bucket.currentWeight > best.currentWeight ||
                    (bucket.currentWeight === best.currentWeight &&
                        bucket.category !== lastCategory &&
                        best.category === lastCategory)
                ) {
                    best = bucket;
                }
            }

            if (!best) break;

            best.currentWeight -= total;
            lastCategory = best.category;
            randomizedData.push(best.items.pop());
        }

        return randomizedData;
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
        // Pass the raw data through the randomizer before saving it
        watchfaceData = randomizeWatchfaces(watchfaces); 
        renderApp();      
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
            const buttonText = wf.isFree ? '<i class="fa-solid fa-download"></i> Download' : '<i class="fa-solid fa-cart-shopping"></i> Get Premium Version';
            const buttonClass = wf.isFree ? 'premium-btn free' : 'premium-btn';
            const features = Array.isArray(wf.features) ? wf.features : [];
            const rawImage = wf.image || "";
            const imageSrc = resolveImageSrc(rawImage);
            
            const watchModel = categoriesData.find(cat => cat.id === wf.category)?.name || wf.category || "";

            return `
            <div class="wf-card" data-category="${wf.category || ""}" data-card-index="${index}">
                <div class="card-image loading">
                    <img src="${imageSrc}" alt="${wf.title || "Watchface"}" loading="lazy" decoding="async" onload="this.parentElement.classList.remove('loading')" onerror="this.parentElement.classList.remove('loading')">
                    
                    <div class="wf-drawer">
                        <h4><b><u>Features</u></b></h4>
                        <ul>
                            ${features.map(feature => `<li>${feature}</li>`).join('')}
                        </ul>
                        <a href="${buttonLink}" target="_blank" class="${buttonClass}">
                            ${buttonText}
                        </a>
                    </div>
                </div>
                
                <div class="card-content clickable-area">
                    <h3>${wf.title || ""}</h3>
                    <div class="compatibility">
                        <span>${watchModel}</span>
                    </div>
                </div>
            </div>
            `;
        }).join('');

        // Estimate initial clone count so even 1 watchface fills wide screens cleanly
        const minCardSlotWidth = 285;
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