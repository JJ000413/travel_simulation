// ==========================================================================
// SafeTravel Sim - Application State & LocalStorage Configuration
// ==========================================================================
const STORAGE_KEY = "safetravel_sim_state_v4";

const state = {
    // Current travel progress state
    selectedCountry: null, // "Egypt" for MVP
    gameState: "start", // "start" | "playing" | "result" | "report"
    currentDay: 1, // 1 to 7
    totalScore: 0,
    
    // Log of user's choices. Index 0 corresponds to Day 1
    // Format: { day: 1, firstChoiceId: 1, firstScore: 10, firstEval: "appropriate", currentChoiceId: 1, retried: false }
    choicesLog: [], 
    
    // Loaded data cache
    scenarios: null,
    embassyData: null,
    safetyData: null,
    travelWarningData: null,
    
    // Active sorting variables (for Day 4 & 6)
    activeSubScenario: null, // "card" | "cash" for Day 4
    sortingPool: [], // Unselected steps
    sortingOrdered: [], // Selected steps in order
    
    // Active wardrobe variables (for Day 3)
    activeGender: "female", // "female" | "male"
    selectedBottom: "반바지",
    selectedTop: "반팔",
    selectedHair: "착용하지 않음"
};

// Default Egypt Fallback Info
const EGYPT_STATIC_INFO = {
    capital: "카이로 (Cairo)",
    language: "아랍어 (Arabic)",
    currency: "이집트 파운드 (EGP)",
    security_status: "일부 지역 적색경보(철수권고), 그 외 전 지역 황색경보(여행자제)"
};

// Area weight map for final report evaluation
const EVALUATION_AREAS = {
    1: "entry",    // 1일차: 입출국 준비
    2: "culture",  // 2일차: 문화 이해
    3: "culture",  // 3일차: 문화 이해
    4: "safety",   // 4일차: 안전사고 대응
    5: "culture",  // 5일차: 문화 이해
    6: "service",  // 6일차: 공식정보 및 공관 활용
    7: "entry"     // 7일차: 입출국 준비
};

// Search Country coordinate & zoom map
const SEARCH_COUNTRY_COORDS = {
    "egypt": { center: [26.8206, 30.8025], zoom: 5, nameKor: "이집트", nameEng: "Egypt", playable: true },
    "이집트": { center: [26.8206, 30.8025], zoom: 5, nameKor: "이집트", nameEng: "Egypt", playable: true },
    "japan": { center: [36.2048, 138.2529], zoom: 5, nameKor: "일본", nameEng: "Japan", playable: false },
    "일본": { center: [36.2048, 138.2529], zoom: 5, nameKor: "일본", nameEng: "Japan", playable: false },
    "korea": { center: [35.9078, 127.7669], zoom: 7, nameKor: "대한민국", nameEng: "South Korea", playable: false },
    "한국": { center: [35.9078, 127.7669], zoom: 7, nameKor: "대한민국", nameEng: "South Korea", playable: false },
    "대한민국": { center: [35.9078, 127.7669], zoom: 7, nameKor: "대한민국", nameEng: "South Korea", playable: false },
    "usa": { center: [37.0902, -95.7129], zoom: 4, nameKor: "미국", nameEng: "USA", playable: false },
    "us": { center: [37.0902, -95.7129], zoom: 4, nameKor: "미국", nameEng: "USA", playable: false },
    "미국": { center: [37.0902, -95.7129], zoom: 4, nameKor: "미국", nameEng: "USA", playable: false },
    "france": { center: [46.2276, 2.2137], zoom: 5, nameKor: "프랑스", nameEng: "France", playable: false },
    "프랑스": { center: [46.2276, 2.2137], zoom: 5, nameKor: "프랑스", nameEng: "France", playable: false }
};

// ==========================================================================
// Initialization & Map Rendering
// ==========================================================================
document.addEventListener("DOMContentLoaded", () => {
    loadSavedState();
    
    // ENFORCE: Every fresh reload (F5) must start at the world map (ignore saved mid-game session state)
    if (state.gameState === "playing" || state.gameState === "result" || state.gameState === "report") {
        resetSimulatorStateSilent();
    }
    
    initMap();
    loadLocalJSONData();
    setupEventHandlers();
});

let map;
let egyptPolygon;
const EGYPT_BORDER_COORDS = [
    [31.6, 25.0], [22.0, 25.0], [22.0, 36.9], [24.0, 35.5], [27.2, 33.8],
    [29.9, 32.5], [29.5, 34.9], [31.3, 34.2], [31.3, 32.3], [31.6, 31.0],
    [31.2, 29.9], [31.6, 25.0]
];

function initMap() {
    // Zoom map directly to show global coordinates centered on Egypt/Middle East
    map = L.map('map', {
        center: [26.8206, 30.8025],
        zoom: 4,
        zoomControl: true,
        minZoom: 2,
        maxZoom: 10
    });

    setTimeout(() => {
        map.invalidateSize();
        map.setView([26.8206, 30.8025], 3);
    }, 300);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);

    // Egypt border outline
    egyptPolygon = L.polygon(EGYPT_BORDER_COORDS, {
        color: 'transparent',
        fillColor: 'transparent',
        weight: 0,
        interactive: true
    }).addTo(map);

    // Cairo marker
    const customIcon = L.divIcon({
        className: 'pulse-marker',
        html: '',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
    });

    const marker = L.marker([30.0444, 31.2357], { icon: customIcon }).addTo(map);
    marker.bindTooltip("<div class='glowing-tooltip'>🇪🇬 이집트 (Egypt) 클릭!</div>", {
        permanent: true,
        direction: 'top',
        className: 'custom-leaflet-tooltip',
        interactive: true
    });

    // Click events
    const triggerSelect = () => selectEgypt();
    marker.on('click', triggerSelect);
    egyptPolygon.on('click', triggerSelect);
    marker.on('tooltipopen', (e) => {
        const el = e.tooltip.getElement();
        if (el) {
            el.style.cursor = 'pointer';
            el.addEventListener('click', (ev) => {
                ev.stopPropagation();
                triggerSelect();
            });
        }
    });

    // Set initial grid class
    const layout = document.getElementById("main-layout");
    layout.className = "main-container start-state";

    // If state already has country selected, trigger selection visually
    if (state.selectedCountry === "Egypt") {
        selectEgyptVisuals();
    }
}

function selectEgypt() {
    state.selectedCountry = "Egypt";
    saveState();
    selectEgyptVisuals();
}

function selectEgyptVisuals() {
    // Shrink the map and show the start screen next to it
    const layout = document.getElementById("main-layout");
    layout.className = "main-container selected-state";

    // Show Sim Card start screen, keep country info card hidden
    document.getElementById("sim-card").classList.remove("hidden");
    document.getElementById("sim-start-view").classList.remove("hidden");
    document.getElementById("sim-play-view").classList.add("hidden");
    document.getElementById("sim-episode-result-view").classList.add("hidden");
    document.getElementById("sim-final-report-view").classList.add("hidden");
    document.getElementById("sim-unsupported-view").classList.add("hidden");
    
    document.getElementById("country-info-card").classList.remove("hidden");

    if (egyptPolygon) {
        egyptPolygon.setStyle({
            color: '#06b6d4',
            fillColor: '#06b6d4',
            fillOpacity: 0.15,
            weight: 3
        });
        const path = egyptPolygon._path;
        if (path) path.classList.add('glowing-egypt-border');
    }

    hydrateEgyptData();

    // 그리드 전환 애니메이션이 끝난 후 지도의 크기를 갱신하고 이집트에 부드럽게 포커싱합니다.
    setTimeout(() => {
        if (map) {
            map.invalidateSize();
            map.setView([26.8206, 30.8025], 5, { animate: true, duration: 1.0 });
        }
    }, 350);
}

// ==========================================================================
// Local JSON File Loading
// ==========================================================================
async function loadLocalJSONData() {
    try {
        // Load sliced Egypt files from data/ directory
        const [basic, embassy, environment, security, safety, warning, scenarios] = await Promise.all([
            fetch('data/egypt-basic.json').then(r => r.json()).catch(() => null),
            fetch('data/egypt-embassy.json').then(r => r.json()).catch(() => null),
            fetch('data/egypt-environment.json').then(r => r.json()).catch(() => null),
            fetch('data/egypt-security.json').then(r => r.json()).catch(() => null),
            fetch('data/egypt-safety.json').then(r => r.json()).catch(() => null),
            fetch('data/egypt-warning.json').then(r => r.json()).catch(() => null),
            fetch('scenarios.json').then(r => r.json())
        ]);

        state.embassyData = embassy;
        state.safetyData = safety;
        state.travelWarningData = warning;
        state.scenarios = scenarios;

        // If game is already running or country is pre-selected, restore view safely
        restoreGameSession();
    } catch (e) {
        console.error("Error loading sliced JSON configurations:", e);
    }
}

function formatSafetyNoticeContent(content) {
    if (!content) return "";
    let txt = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    
    // Automatically add line breaks before common bullet characters for clean layout
    txt = txt.replace(/○/g, "<br><br>○ ");
    txt = txt.replace(/☞/g, "<br><br>☞ ");
    txt = txt.replace(/■/g, "<br><br>■ ");
    txt = txt.replace(/\.-\s*/g, ".<br><br>- ");
    txt = txt.replace(/([.!?])\s*-\s*/g, "$1<br><br>- ");
    
    // Remove leading extra line breaks
    while (txt.startsWith("<br>")) {
        txt = txt.substring(4);
    }
    return txt.trim();
}

function hydrateEgyptData() {
    document.getElementById("country-title").innerHTML = `<img src="./images/egypt.png" alt="이집트 국기" class="country-flag-icon"> 이집트 (Egypt)`;
    
    // Warning status
    const warningBadge = document.getElementById("travel-warning-badge");
    const warnItem = state.travelWarningData && state.travelWarningData[0];
    if (warnItem) {
        warningBadge.innerText = warnItem.limita_partial || warnItem.attention_partial || EGYPT_STATIC_INFO.security_status;
        warningBadge.className = "warning-badge warning-lvl2-bg";
    }

    document.getElementById("info-capital").innerText = EGYPT_STATIC_INFO.capital;
    document.getElementById("info-language").innerText = EGYPT_STATIC_INFO.language;
    document.getElementById("info-currency").innerText = EGYPT_STATIC_INFO.currency;
    document.getElementById("info-security").innerText = EGYPT_STATIC_INFO.security_status;

    // Embassy
    const embassy = state.embassyData && state.embassyData[0];
    if (embassy) {
        document.getElementById("embassy-name").innerText = embassy.embassy_kor_nm;
        document.getElementById("embassy-tel").innerText = embassy.tel_no;
        document.getElementById("embassy-urgent").innerText = embassy.urgency_tel_no;
        document.getElementById("embassy-addr").innerText = embassy.emblgbd_addr;
    }

    // Safety notices
    const safetyList = document.getElementById("safety-notices-list");
    safetyList.innerHTML = "";
    if (state.safetyData && state.safetyData.length > 0) {
        state.safetyData.slice(0, 3).forEach(notice => {
            safetyList.innerHTML += `
                <div class="safety-item">
                    <div class="safety-item-header">
                        <span class="safety-title">${notice.title}</span>
                        <span class="safety-date">${notice.wrtDt}</span>
                    </div>
                    <p class="safety-desc">${formatSafetyNoticeContent(notice.content)}</p>
                </div>
            `;
        });
    } else {
        safetyList.innerHTML = `<div style="padding:16px; color:var(--text-muted); text-align:center;">안전공지 데이터가 없습니다.</div>`;
    }
}

// ==========================================================================
// Setup Events
// ==========================================================================
function setupEventHandlers() {
    // Logo home button click (returns to world map)
    document.getElementById("logo-btn").addEventListener("click", () => {
        resetSimulatorState();
    });

    // Accordion
    const accHeader = document.getElementById("btn-safety-notices");
    accHeader.addEventListener("click", () => {
        const list = document.getElementById("safety-notices-list");
        accHeader.classList.toggle("active");
        list.classList.toggle("show");
    });

    // Start Simulation
    document.getElementById("btn-start-sim").addEventListener("click", () => {
        state.gameState = "playing";
        state.currentDay = 1;
        state.choicesLog = [];
        state.totalScore = 0;
        saveState();
        enterSimulationMode();
    });

    // Search Box Event Listeners
    const searchInput = document.getElementById("map-search-input");
    const searchBtn = document.getElementById("btn-map-search");
    
    const handleSearch = () => {
        const query = searchInput.value.trim().toLowerCase();
        if (!query) return;
        executeCountrySearch(query);
    };

    searchBtn.addEventListener("click", handleSearch);
    searchInput.addEventListener("keypress", (e) => {
        if (e.key === "Enter") handleSearch();
    });

    // Unsupported View "세계지도로 돌아가기" back button
    document.getElementById("btn-back-to-map-unsupported").addEventListener("click", () => {
        resetSimulatorStateSilent();
        
        // Restore start map view
        const layout = document.getElementById("main-layout");
        layout.className = "main-container start-state";
        
        document.getElementById("map-panel-container").classList.remove("hidden");
        document.getElementById("sim-card").classList.add("hidden");
        document.getElementById("country-info-card").classList.add("hidden");
        
        // Remove active polygons highlight
        if (egyptPolygon) {
            egyptPolygon.setStyle({
                color: 'transparent',
                fillColor: 'transparent',
                weight: 0
            });
            const path = egyptPolygon._path;
            if (path) path.classList.remove('glowing-egypt-border');
        }
        
        // 그리드 전환 애니메이션이 끝난 후 지도의 크기를 갱신하고 세계지도 크기로 줌아웃합니다.
        setTimeout(() => {
            if (map) {
                map.invalidateSize();
                map.setView([26.8206, 30.8025], 3, { animate: true, duration: 0.8 });
            }
        }, 350);
        searchInput.value = "";
    });

    // Wardrobe Gender Selection (Day 3)
    const btnFemale = document.getElementById("btn-gender-female");
    const btnMale = document.getElementById("btn-gender-male");
    const hairContainer = document.getElementById("wardrobe-hair-container");

    btnFemale.addEventListener("click", () => {
        btnFemale.classList.add("selected");
        btnMale.classList.remove("selected");
        hairContainer.classList.remove("hidden");
        state.activeGender = "female";
        validateSubmitButton();
    });
    btnMale.addEventListener("click", () => {
        btnMale.classList.add("selected");
        btnFemale.classList.remove("selected");
        hairContainer.classList.add("hidden");
        state.activeGender = "male";
        validateSubmitButton();
    });

    // Closet inputs change
    document.getElementById("select-wardrobe-bottom").addEventListener("change", (e) => {
        state.selectedBottom = e.target.value;
    });
    document.getElementById("select-wardrobe-top").addEventListener("change", (e) => {
        state.selectedTop = e.target.value;
    });
    document.getElementById("select-wardrobe-hair").addEventListener("change", (e) => {
        state.selectedHair = e.target.value;
    });

    // Day 4 Subscenario 선택
    document.getElementById("btn-lost-card").addEventListener("click", () => {
        selectDay4SubScenario("card");
    });
    document.getElementById("btn-lost-cash").addEventListener("click", () => {
        selectDay4SubScenario("cash");
    });

    // Submit button
    document.getElementById("btn-submit-action").addEventListener("click", () => {
        processActionSubmission();
    });

    // Next Day & Retry
    document.getElementById("btn-next-day").addEventListener("click", () => {
        goToNextDay();
    });
    document.getElementById("btn-retry-choice").addEventListener("click", () => {
        setupEpisodeRetry();
    });

    // Restart travel
    document.getElementById("btn-restart-travel").addEventListener("click", () => {
        resetSimulatorState();
    });
}

// ==========================================================================
// Simulation Game Loop Engine
// ==========================================================================
function enterSimulationMode() {
    // Layout state playing-state: hide map entirely, simulator centered
    const layout = document.getElementById("main-layout");
    layout.className = "main-container playing-state";

    document.getElementById("map-panel-container").classList.add("hidden");
    document.getElementById("country-info-card").classList.add("hidden");

    // Hide start screen, show play screen
    document.getElementById("sim-card").classList.remove("hidden");
    document.getElementById("sim-start-view").classList.add("hidden");
    document.getElementById("sim-play-view").classList.remove("hidden");
    document.getElementById("sim-episode-result-view").classList.add("hidden");
    document.getElementById("sim-final-report-view").classList.add("hidden");
    document.getElementById("sim-unsupported-view").classList.add("hidden");

    loadCurrentDayScenario();
}

function loadCurrentDayScenario() {
    if (!state.scenarios) return;
    
    const egyptScenarios = state.scenarios["Egypt"];
    const scenario = egyptScenarios[state.currentDay - 1];

    // Hydrate progress bars & tags
    document.getElementById("sim-day-indicator").innerText = `DAY ${state.currentDay} / 7`;
    document.getElementById("sim-episode-title").innerText = scenario.title;
    
    const progress = (state.currentDay / 7) * 100;
    document.getElementById("sim-progress").style.width = `${progress}%`;

    document.getElementById("sim-image").src = scenario.image;
    document.getElementById("sim-question-desc").innerText = scenario.description;

    // Reset interaction views
    document.getElementById("sim-standard-choices").classList.add("hidden");
    document.getElementById("sim-wardrobe-container").classList.add("hidden");
    document.getElementById("sim-sorting-container").classList.add("hidden");
    
    // Disable submit
    const submitBtn = document.getElementById("btn-submit-action");
    submitBtn.disabled = true;
    submitBtn.innerText = "대응 결정하기";

    // Route scenario by type
    if (scenario.type === "selection") {
        renderStandardSelection(scenario.choices);
    } else if (scenario.type === "wardrobe") {
        renderWardrobeSelection();
    } else if (scenario.type === "sorting") {
        renderSortingSelection(scenario.steps);
    } else if (scenario.type === "sorting_split") {
        renderSortingSplitSelection();
    }
}

// --------------------------------------------------------------------------
// Search Box Core Matching Handler
// --------------------------------------------------------------------------
function executeCountrySearch(query) {
    const match = SEARCH_COUNTRY_COORDS[query];
    
    if (match) {
        if (match.playable) {
            // Playable country selected (Egypt)
            selectEgypt();
        } else {
            // Other supported countries (Japan, Korea, USA, France) - zoom and show Coming Soon
            map.setView(match.center, match.zoom, { animate: true, duration: 1.5 });
            
            // Toggle split layout next to the map
            const layout = document.getElementById("main-layout");
            layout.className = "main-container selected-state";
            
            document.getElementById("sim-card").classList.remove("hidden");
            document.getElementById("sim-unsupported-view").classList.remove("hidden");
            
            // Hide other start/play views
            document.getElementById("sim-start-view").classList.add("hidden");
            document.getElementById("sim-play-view").classList.add("hidden");
            document.getElementById("sim-episode-result-view").classList.add("hidden");
            document.getElementById("sim-final-report-view").classList.add("hidden");
            
            // Populate Coming Soon card contents
            document.getElementById("unsupported-country-title").innerText = `${match.nameKor} (${match.nameEng}) 준비 중`;
            document.getElementById("unsupported-country-desc").innerText = `현재 ${match.nameKor}은(는) 외교부 공공데이터 연동 및 시뮬레이션 시나리오를 개발 준비 중입니다.`;
            
            document.getElementById("country-info-card").classList.add("hidden");
        }
    } else {
        alert(`'${query}' 국가를 찾을 수 없습니다. MVP 버전에서는 '이집트'를 검색하거나 지도에서 선택해 주세요!`);
    }
}

// --------------------------------------------------------------------------
// View Renders by Interaction Type
// --------------------------------------------------------------------------
function renderStandardSelection(choices) {
    const container = document.getElementById("sim-standard-choices");
    container.innerHTML = "";
    container.classList.remove("hidden");

    choices.forEach(choice => {
        container.innerHTML += `
            <div class="choice-option" data-id="${choice.id}">
                <input type="radio" name="sim-choice" id="choice-${choice.id}" value="${choice.id}">
                <label for="choice-${choice.id}" class="choice-text">${choice.text}</label>
            </div>
        `;
    });

    const cards = container.querySelectorAll(".choice-option");
    cards.forEach(card => {
        card.addEventListener("click", () => {
            cards.forEach(c => c.classList.remove("selected"));
            card.classList.add("selected");
            card.querySelector("input").checked = true;
            validateSubmitButton();
        });
    });
}

function renderWardrobeSelection() {
    document.getElementById("sim-wardrobe-container").classList.remove("hidden");
    
    // Load current selections to match state
    document.getElementById("select-wardrobe-bottom").value = state.selectedBottom;
    document.getElementById("select-wardrobe-top").value = state.selectedTop;
    document.getElementById("select-wardrobe-hair").value = state.selectedHair;

    if (state.activeGender === "female") {
        document.getElementById("btn-gender-female").classList.add("selected");
        document.getElementById("btn-gender-male").classList.remove("selected");
        document.getElementById("wardrobe-hair-container").classList.remove("hidden");
    } else {
        document.getElementById("btn-gender-male").classList.add("selected");
        document.getElementById("btn-gender-female").classList.remove("selected");
        document.getElementById("wardrobe-hair-container").classList.add("hidden");
    }

    validateSubmitButton();
}

function renderSortingSelection(steps) {
    const container = document.getElementById("sim-sorting-container");
    container.classList.remove("hidden");
    document.getElementById("sorting-scenario-selector").classList.add("hidden");
    
    const playBlock = document.getElementById("sorting-play-block");
    playBlock.classList.remove("hidden");

    // Shuffle pool cards initially if sorting lists are empty
    if (state.sortingPool.length === 0 && state.sortingOrdered.length === 0) {
        state.sortingPool = [...steps].sort(() => Math.random() - 0.5);
    }

    renderSortingPiles();
    validateSubmitButton();
}

function renderSortingSplitSelection() {
    const container = document.getElementById("sim-sorting-container");
    container.classList.remove("hidden");
    
    const selector = document.getElementById("sorting-scenario-selector");
    const playBlock = document.getElementById("sorting-play-block");

    if (!state.activeSubScenario) {
        selector.classList.remove("hidden");
        playBlock.classList.add("hidden");
    } else {
        selector.classList.add("hidden");
        playBlock.classList.remove("hidden");
        
        const scenario = state.scenarios["Egypt"][state.currentDay - 1];
        const steps = scenario.sub_scenarios[state.activeSubScenario].steps;
        
        if (state.sortingPool.length === 0 && state.sortingOrdered.length === 0) {
            state.sortingPool = [...steps].sort(() => Math.random() - 0.5);
        }
        
        renderSortingPiles();
    }
    validateSubmitButton();
}

function selectDay4SubScenario(type) {
    state.activeSubScenario = type;
    state.sortingPool = [];
    state.sortingOrdered = [];
    saveState();
    
    renderSortingSplitSelection();
}

// --------------------------------------------------------------------------
// Sorting Pile Drag-free click handlers
// --------------------------------------------------------------------------
function renderSortingPiles() {
    const poolList = document.getElementById("sorting-pool-items");
    const orderedList = document.getElementById("sorting-ordered-items");

    poolList.innerHTML = "";
    orderedList.innerHTML = "";

    // Pool items
    state.sortingPool.forEach((item, index) => {
        const card = document.createElement("div");
        card.className = "sorting-card";
        card.innerHTML = `<span>${item.text}</span> <i class="fa-solid fa-plus icon"></i>`;
        card.addEventListener("click", () => {
            // Move from pool to ordered
            state.sortingOrdered.push(item);
            state.sortingPool.splice(index, 1);
            saveState();
            renderSortingPiles();
            validateSubmitButton();
        });
        poolList.appendChild(card);
    });

    // Ordered items
    state.sortingOrdered.forEach((item, index) => {
        const card = document.createElement("div");
        card.className = "sorting-card ordered";
        card.innerHTML = `<span class="badge-num">${index + 1}</span> <span>${item.text}</span> <i class="fa-solid fa-xmark icon"></i>`;
        card.addEventListener("click", () => {
            // Move back from ordered to pool
            state.sortingPool.push(item);
            state.sortingOrdered.splice(index, 1);
            saveState();
            renderSortingPiles();
            validateSubmitButton();
        });
        orderedList.appendChild(card);
    });

    if (state.sortingPool.length === 0 && state.sortingOrdered.length > 0) {
        poolList.innerHTML = `<div class="sorting-empty-msg"><i class="fa-solid fa-check-double"></i> 모든 카드를 배치했습니다.</div>`;
    }
    if (state.sortingOrdered.length === 0) {
        orderedList.innerHTML = `<div class="sorting-empty-msg">클릭하여 순서대로 카드를 채우세요.</div>`;
    }
}

// Validate button
function validateSubmitButton() {
    if (!state.scenarios) return;
    
    const scenario = state.scenarios["Egypt"][state.currentDay - 1];
    const submitBtn = document.getElementById("btn-submit-action");
    let enabled = false;

    if (scenario.type === "selection") {
        const radio = document.querySelector('input[name="sim-choice"]:checked');
        if (radio) enabled = true;
    } else if (scenario.type === "wardrobe") {
        enabled = true; // Closet dropdowns are pre-populated
    } else if (scenario.type === "sorting") {
        if (state.sortingOrdered.length === 4) enabled = true;
    } else if (scenario.type === "sorting_split") {
        if (state.activeSubScenario && state.sortingOrdered.length === 4) enabled = true;
    }

    submitBtn.disabled = !enabled;
    if (enabled) {
        submitBtn.innerText = "대응 행동 결정 (결과 확인)";
    } else {
        submitBtn.innerText = "선택지를 채워주세요";
    }
}

// ==========================================================================
// Action Processing (The Heart of the Decision evaluation)
// ==========================================================================
function processActionSubmission() {
    const scenario = state.scenarios["Egypt"][state.currentDay - 1];
    let score = 0;
    let evalStatus = "caution_required"; // default
    let reactionText = "";
    let commentaryText = "";
    let choiceTextForLog = "";
    let selectedChoiceId = null;

    // 1. Selection Scenarios (Days 1, 2, 5, 7)
    if (scenario.type === "selection") {
        const radio = document.querySelector('input[name="sim-choice"]:checked');
        selectedChoiceId = parseInt(radio.value);
        const choice = scenario.choices.find(c => c.id === selectedChoiceId);

        score = choice.score;
        evalStatus = choice.evaluation;
        reactionText = choice.character_reaction;
        commentaryText = choice.commentary;
        choiceTextForLog = choice.text;
    } 
    // 2. Closet Scenario (Day 3)
    else if (scenario.type === "wardrobe") {
        selectedChoiceId = `${state.activeGender}_${state.selectedBottom}_${state.selectedTop}_${state.selectedHair}`;
        choiceTextForLog = `성별: ${state.activeGender === "female" ? "여성" : "남성"} | 하의: ${state.selectedBottom} | 상의: ${state.selectedTop}`;
        if (state.activeGender === "female") {
            choiceTextForLog += ` | 머리: ${state.selectedHair}`;
        }

        const evals = scenario.evaluations;
        
        if (state.activeGender === "female") {
            if (state.selectedBottom === "긴바지" && state.selectedTop === "긴팔" && state.selectedHair === "스카프") {
                // Perfect female
                score = evals.female_perfect.score;
                evalStatus = evals.female_perfect.evaluation;
                reactionText = evals.female_perfect.character_reaction;
                commentaryText = evals.female_perfect.commentary;
            } else if (state.selectedBottom === "긴바지" && state.selectedTop === "반팔" && state.selectedHair === "스카프") {
                // Short arm female
                score = evals.female_short_arm.score;
                evalStatus = evals.female_short_arm.evaluation;
                reactionText = evals.female_short_arm.character_reaction;
                commentaryText = evals.female_short_arm.commentary;
            } else if (state.selectedBottom === "반바지") {
                // Short pants
                score = evals.bottom_short.score;
                evalStatus = evals.bottom_short.evaluation;
                reactionText = evals.bottom_short.character_reaction;
                commentaryText = evals.bottom_short.commentary;
            } else if (state.selectedBottom === "긴바지" && state.selectedTop === "긴팔" && state.selectedHair === "모자") {
                // No scarf / hat
                score = evals.no_scarf_female.score;
                evalStatus = evals.no_scarf_female.evaluation;
                reactionText = evals.no_scarf_female.character_reaction;
                commentaryText = evals.no_scarf_female.commentary;
            } else {
                // Worst
                score = evals.worst.score;
                evalStatus = evals.worst.evaluation;
                reactionText = evals.worst.character_reaction;
                commentaryText = evals.worst.commentary;
            }
        } else {
            // Male
            if (state.selectedBottom === "긴바지" && state.selectedTop === "긴팔") {
                // Perfect male
                score = evals.male_perfect.score;
                evalStatus = evals.male_perfect.evaluation;
                reactionText = evals.male_perfect.character_reaction;
                commentaryText = evals.male_perfect.commentary;
            } else if (state.selectedBottom === "긴바지" && state.selectedTop === "반팔") {
                // Short arm male
                score = evals.male_short_arm.score;
                evalStatus = evals.male_short_arm.evaluation;
                reactionText = evals.male_short_arm.character_reaction;
                commentaryText = evals.male_short_arm.commentary;
            } else if (state.selectedBottom === "반바지") {
                // Short bottom
                score = evals.bottom_short.score;
                evalStatus = evals.bottom_short.evaluation;
                reactionText = evals.bottom_short.character_reaction;
                commentaryText = evals.bottom_short.commentary;
            } else {
                score = evals.worst.score;
                evalStatus = evals.worst.evaluation;
                reactionText = evals.worst.character_reaction;
                commentaryText = evals.worst.commentary;
            }
        }
    } 
    // 3. Sorting Split Scenario (Day 4)
    else if (scenario.type === "sorting_split") {
        const sub = scenario.sub_scenarios[state.activeSubScenario];
        selectedChoiceId = `${state.activeSubScenario}_` + state.sortingOrdered.map(x => x.id).join("_");
        choiceTextForLog = `${state.activeSubScenario === "card" ? "카드분실" : "현금분실"} 순서: ` + state.sortingOrdered.map(x => state.sortingOrdered.indexOf(x)+1 + "." + x.text.substring(0, 10)).join(" -> ");

        const submittedOrder = state.sortingOrdered.map(x => x.id);
        const correctOrder = sub.correct_order;

        const isPerfect = submittedOrder.every((val, i) => val === correctOrder[i]);

        if (isPerfect) {
            score = sub.results.perfect.score;
            evalStatus = sub.results.perfect.evaluation;
            reactionText = "순서를 완벽하게 배열하여 조치 완료했습니다.";
            commentaryText = sub.results.perfect.commentary;
        } else {
            if (state.activeSubScenario === "card") {
                // Card logic
                const firstTwo = submittedOrder.slice(0, 2);
                if (firstTwo.includes("A1") && firstTwo.includes("A2")) {
                    score = sub.results.semi_perfect.score;
                    evalStatus = sub.results.semi_perfect.evaluation;
                    commentaryText = sub.results.semi_perfect.commentary;
                } else if (submittedOrder.indexOf("A3") < submittedOrder.indexOf("A2")) {
                    // Police first but no card stop
                    if (submittedOrder.includes("A2")) {
                        score = sub.results.wrong_priority.score;
                        evalStatus = sub.results.wrong_priority.evaluation;
                        commentaryText = sub.results.wrong_priority.commentary;
                    } else {
                        score = sub.results.no_stop.score;
                        evalStatus = sub.results.no_stop.evaluation;
                        commentaryText = sub.results.no_stop.commentary;
                    }
                } else {
                    score = sub.results.chasing.score;
                    evalStatus = sub.results.chasing.evaluation;
                    commentaryText = sub.results.chasing.commentary;
                }
            } else {
                // Cash logic
                const firstTwo = submittedOrder.slice(0, 2);
                if (firstTwo.includes("B1") && firstTwo.includes("B2")) {
                    score = sub.results.semi_perfect.score;
                    evalStatus = sub.results.semi_perfect.evaluation;
                    commentaryText = sub.results.semi_perfect.commentary;
                } else if (submittedOrder.indexOf("B3") === 0 || submittedOrder.indexOf("B3") === 1) {
                    score = sub.results.family_first.score;
                    evalStatus = sub.results.family_first.evaluation;
                    commentaryText = sub.results.family_first.commentary;
                } else {
                    score = sub.results.no_safety.score;
                    evalStatus = sub.results.no_safety.evaluation;
                    commentaryText = sub.results.no_safety.commentary;
                }
            }
            reactionText = "순서 배열에 일부 오류가 있어 아쉬운 피드백을 받았습니다.";
        }
    } 
    // 4. Standard Sorting (Day 6)
    else if (scenario.type === "sorting") {
        selectedChoiceId = "sort_" + state.sortingOrdered.map(x => x.id).join("_");
        choiceTextForLog = "순서: " + state.sortingOrdered.map((x, i) => `${i+1}.${x.text.substring(0, 10)}`).join(" -> ");

        const submittedOrder = state.sortingOrdered.map(x => x.id);
        const correctOrder = scenario.correct_order;

        const isPerfect = submittedOrder.every((val, i) => val === correctOrder[i]);

        if (isPerfect) {
            score = scenario.results.perfect.score;
            evalStatus = scenario.results.perfect.evaluation;
            reactionText = scenario.results.perfect.commentary;
            commentaryText = "경찰서 분실신고서와 대사관 방문 등 원칙을 완벽히 이행했습니다.";
        } else {
            score = scenario.results.wrong.score;
            evalStatus = scenario.results.wrong.evaluation;
            reactionText = "잘못된 행정 순서입니다. 대사관 방문 시 필수 서류가 누락되어 시간을 낭비했습니다.";
            commentaryText = scenario.results.wrong.commentary;
        }
    }

    // Check if this day has already been evaluated (meaning it's a retry)
    const logIndex = state.currentDay - 1;
    const existingLog = state.choicesLog[logIndex];
    let isRetry = false;

    if (existingLog) {
        isRetry = true;
        existingLog.currentChoiceId = selectedChoiceId;
        existingLog.retried = true;
    } else {
        state.choicesLog[logIndex] = {
            day: state.currentDay,
            firstChoiceId: selectedChoiceId,
            firstChoiceText: choiceTextForLog,
            firstScore: score,
            firstEval: evalStatus,
            currentChoiceId: selectedChoiceId,
            retried: false
        };
        state.totalScore += score;
    }

    state.gameState = "result";
    saveState();

    // Show result view card
    renderEpisodeResultCard(score, evalStatus, reactionText, commentaryText, scenario.source_card);
}

function renderEpisodeResultCard(score, evalStatus, reaction, commentary, source) {
    // Layout state result-state: hide map entirely, simulator centered
    const layout = document.getElementById("main-layout");
    layout.className = "main-container result-state";

    document.getElementById("map-panel-container").classList.add("hidden");
    document.getElementById("country-info-card").classList.add("hidden");

    document.getElementById("sim-play-view").classList.add("hidden");
    
    const resultView = document.getElementById("sim-episode-result-view");
    resultView.classList.remove("hidden");

    // Title
    document.getElementById("episode-result-title").innerText = `${state.currentDay}일차 대응 결과`;

    // Load dynamic feedback image based on day and evalStatus
    let feedbackImg = "";
    if (state.currentDay === 1) {
        feedbackImg = (evalStatus === "appropriate") ? "./images/day1_correct.png" : "./images/day1_incorrect.png";
    } else if (state.currentDay === 2) {
        const log = state.choicesLog[1]; // Day 2 log
        const choiceId = log ? log.currentChoiceId : null;
        if (choiceId === 1) {
            feedbackImg = "./images/day2_correct.png";
        } else if (choiceId === 3) {
            feedbackImg = "./images/day2_restroom.png";
        } else {
            feedbackImg = "./images/day2_incorrect.png";
        }
    } else if (state.currentDay === 3) {
        feedbackImg = (evalStatus === "appropriate") ? "./images/day3_correct.png" : "./images/day3_incorrect.png";
    } else if (state.currentDay === 4) {
        feedbackImg = (evalStatus === "appropriate") ? "./images/day4_correct.png" : "./images/day4_incorrect.png";
    } else if (state.currentDay === 5) {
        feedbackImg = (evalStatus === "appropriate") ? "./images/day5_correct.png" : "./images/day5_incorrect.png";
    } else if (state.currentDay === 6) {
        feedbackImg = (evalStatus === "appropriate") ? "./images/day6_correct.png" : "./images/day6_incorrect.png";
    } else if (state.currentDay === 7) {
        feedbackImg = (evalStatus === "appropriate") ? "./images/day1_correct.png" : "./images/day1_incorrect.png";
    }

    const resultImgEl = document.getElementById("sim-result-image");
    if (resultImgEl) {
        resultImgEl.src = feedbackImg;
    }

    // Badge styling
    const badge = document.getElementById("episode-result-badge");
    const scoreText = document.getElementById("episode-result-score");

    scoreText.innerText = `+${score}점`;

    if (evalStatus === "appropriate") {
        badge.innerText = "적절";
        badge.className = "badge-eval appropriate-bg";
    } else if (evalStatus === "partially_appropriate") {
        badge.innerText = "부분적으로 적절";
        badge.className = "badge-eval partial-bg";
    } else {
        badge.innerText = "주의 필요";
        badge.className = "badge-eval caution-bg";
    }

    // Reaction & Commentary texts
    document.getElementById("episode-result-desc").innerHTML = reaction;
    document.getElementById("episode-result-commentary").innerText = commentary;

    // Handle correct answer list rendering for Day 4 & Day 6
    const answerSec = document.getElementById("episode-correct-answer-section");
    const answerTxt = document.getElementById("episode-correct-answer-text");
    if (answerSec && answerTxt) {
        if (state.currentDay === 4 || state.currentDay === 6) {
            answerSec.classList.remove("hidden");
            const scenario = state.scenarios["Egypt"][state.currentDay - 1];
            let correctOrderIds = [];
            let steps = [];
            
            if (state.currentDay === 4) {
                const sub = scenario.sub_scenarios[state.activeSubScenario];
                correctOrderIds = sub.correct_order;
                steps = sub.steps;
            } else {
                correctOrderIds = scenario.correct_order;
                steps = scenario.steps;
            }
            
            let correctHtml = "<ol style='padding-left: 20px; margin: 4px 0;'>";
            correctOrderIds.forEach((id, index) => {
                const step = steps.find(s => s.id === id);
                correctHtml += `<li style='margin-bottom: 6px;'><strong>${step.text}</strong></li>`;
            });
            correctHtml += "</ol>";
            answerTxt.innerHTML = correctHtml;
        } else {
            answerSec.classList.add("hidden");
            answerTxt.innerHTML = "";
        }
    }

    // Source Card Details
    document.getElementById("source-doc-category").innerText = source.category === "official" ? "공식 자료" : "보조 문화자료";
    document.getElementById("source-doc-category").className = `source-tag ${source.category === "official" ? "official-bg" : "helper-bg"}`;

    document.getElementById("source-data-type").innerText = source.data_type;
    document.getElementById("source-title").innerText = source.title;
    document.getElementById("source-date").innerText = source.date;
    document.getElementById("source-embassy").innerText = source.embassy;
    document.getElementById("source-utilized-content").innerText = source.utilized_content;

    // Enable/Disable next day buttons
    const nextBtn = document.getElementById("btn-next-day");
    if (state.currentDay === 7) {
        nextBtn.innerHTML = `최종 결과 확인 <i class="fa-solid fa-square-poll-vertical"></i>`;
    } else {
        nextBtn.innerHTML = `다음 날짜로 이동 <i class="fa-solid fa-arrow-right"></i>`;
    }
}

// --------------------------------------------------------------------------
// Navigation & State changes
// --------------------------------------------------------------------------
function goToNextDay() {
    if (state.currentDay === 7) {
        state.gameState = "report";
        saveState();
        showFinalReport();
    } else {
        state.currentDay++;
        state.gameState = "playing";
        // Reset sorting and wardrobe values for next day
        state.activeSubScenario = null;
        state.sortingPool = [];
        state.sortingOrdered = [];
        state.activeGender = "female";
        state.selectedBottom = "반바지";
        state.selectedTop = "반팔";
        state.selectedHair = "착용하지 않음";
        saveState();

        document.getElementById("sim-episode-result-view").classList.add("hidden");
        document.getElementById("sim-play-view").classList.remove("hidden");
        loadCurrentDayScenario();
    }
}

function setupEpisodeRetry() {
    state.sortingPool = [];
    state.sortingOrdered = [];
    saveState();

    document.getElementById("sim-episode-result-view").classList.add("hidden");
    document.getElementById("sim-play-view").classList.remove("hidden");
    loadCurrentDayScenario();
}

// ==========================================================================
// Final Report Rendering
// ==========================================================================
function showFinalReport() {
    // Layout state report-state: final report left, country info right
    const layout = document.getElementById("main-layout");
    layout.className = "main-container report-state";

    // Hide map, show country info card & final report
    document.getElementById("map-panel-container").classList.add("hidden");
    document.getElementById("country-info-card").classList.remove("hidden");

    document.getElementById("sim-play-view").classList.add("hidden");
    document.getElementById("sim-episode-result-view").classList.add("hidden");
    document.getElementById("sim-unsupported-view").classList.add("hidden");
    
    const reportView = document.getElementById("sim-final-report-view");
    reportView.classList.remove("hidden");

    // Total score normalization
    document.getElementById("final-total-score").innerText = `${state.totalScore} / 70점`;
    const scorePct = (state.totalScore / 70) * 100;
    document.getElementById("final-total-progress").style.width = `${scorePct}%`;

    // Compute category scores
    let scoreEntry = 0;
    let scoreCulture = 0;
    let scoreSafety = 0;
    let scoreService = 0;

    state.choicesLog.forEach(log => {
        const area = EVALUATION_AREAS[log.day];
        if (area === "entry") scoreEntry += log.firstScore;
        else if (area === "culture") scoreCulture += log.firstScore;
        else if (area === "safety") scoreSafety += log.firstScore;
        else if (area === "service") scoreService += log.firstScore;
    });

    document.getElementById("score-eval-entry").innerText = `${scoreEntry} / 20`;
    document.getElementById("score-eval-culture").innerText = `${scoreCulture} / 20`;
    document.getElementById("score-eval-safety").innerText = `${scoreSafety} / 20`;
    document.getElementById("score-eval-service").innerText = `${scoreService} / 10`;

    document.getElementById("bar-eval-entry").style.width = `${(scoreEntry / 20) * 100}%`;
    document.getElementById("bar-eval-culture").style.width = `${(scoreCulture / 20) * 100}%`;
    document.getElementById("bar-eval-safety").style.width = `${(scoreSafety / 20) * 100}%`;
    document.getElementById("bar-eval-service").style.width = `${(scoreService / 10) * 100}%`;

    // Hydrate history list of first choices
    const historyList = document.getElementById("final-history-list");
    historyList.innerHTML = "";
    
    state.choicesLog.forEach(log => {
        const scenario = state.scenarios["Egypt"][log.day - 1];
        const isCorrect = log.firstScore >= 8;
        const badgeClass = isCorrect ? "badge-success" : (log.firstScore >= 5 ? "badge-warning" : "badge-danger");
        const badgeLabel = log.firstEval === "appropriate" ? "적절" : (log.firstEval === "partially_appropriate" ? "부분 적절" : "주의 필요");

        historyList.innerHTML += `
            <div class="history-item">
                <div class="history-meta">
                    <span class="day">DAY ${log.day}</span>
                    <span class="history-title">${scenario.title}</span>
                </div>
                <div class="history-choice-row">
                    <span class="label">나의 최초 대처:</span>
                    <span class="value">"${log.firstChoiceText}"</span>
                </div>
                <div class="history-score-row">
                    <span class="badge ${badgeClass}">${badgeLabel} (+${log.firstScore}점)</span>
                </div>
            </div>
        `;
    });

    generateLocalFeedbackReport(state.totalScore, scoreEntry, scoreCulture, scoreSafety, scoreService);
}

function generateLocalFeedbackReport(total, entry, culture, safety, service) {
    let evalText = "";
    let wellDone = [];
    let improve = [];
    let reviewDocs = [];

    // General evaluation criteria
    if (total >= 60) {
        evalText = "🏆 <b>최우수 동반안전 체류가 (그린 등급)</b><br>축하합니다! 이집트 입국 서류 검증부터 아랍 사원의 복장 규정, 야간 소지품 도난 및 대사관 영사 긴급 구난 순서까지 완벽하게 이행하셨습니다. 현지 관습과 공식 법률 지침을 정확히 이해하고 대처하는 모범적인 체류 준비 상태를 증명하셨습니다.";
    } else if (total >= 40) {
        evalText = "⚠️ <b>일반적인 안전 체류가 (옐로우 등급)</b><br>대체로 무난한 결정을 내리셨으나, 몇몇 중요 구간(사원 복장 착용 미비 또는 도난 발생 시 경찰서 신고서 누락)에서 행정적 혼선과 바가지 피해에 노출될 수 있는 결정을 최초로 내리셨습니다. 정답 가이드를 복습하여 불이익을 방지하십시오.";
    } else {
        evalText = "🚨 <b>안전 위험 주의 요구자 (레드 등급)</b><br>주의가 시급합니다! 여권 유효기간 규정 미준수나 강도 무단 추적, 세관 문화재 무단 반출 혐의 등 실제 상황이었다면 현지 경찰서 조사를 받거나 입출국이 정지되어 억류될 위험한 초기 대응을 보여주셨습니다. 아래 피드백 수칙들을 암기하시길 강력히 권고합니다.";
    }

    // Strengths analysis
    if (entry >= 16) wellDone.push("입출국 서류 검증과 세관 유물 검역 규정을 올바르게 이해하고 자진 신고하는 습관이 돋보입니다.");
    if (culture >= 16) wellDone.push("이슬람 문화권의 모스크 복장 규정 및 전통적인 오른손 식사 인사 예절을 훌륭히 존중해 주었습니다.");
    if (safety >= 10) wellDone.push("야간 가방 도난 시 신변 안전을 먼저 도모하고 지체 없이 카드를 정지/신출해외송금을 챙기는 대처가 우수합니다.");

    if (wellDone.length === 0) wellDone.push("돌발상황에 처했을 때 무작정 행동하기보다 먼저 안전구역(호텔 로비 등)으로 도피하는 지혜가 보완되면 좋겠습니다.");

    // Weaknesses analysis
    if (entry < 16) {
        improve.push("여권 유효기간은 도착일 기준 항상 최소 6개월 이상 남겨두셔야 하며, 세관 복제품의 영수증과 증서를 반드시 상인에게 확보하여 의심을 차단해야 합니다.");
        reviewDocs.push("이집트 세관 문화재 반출 규제 고시");
    }
    if (culture < 16) {
        improve.push("모스크 등 종교 성역에서는 반바지/반팔 등 신체 노출을 엄격히 자제하고 여성이 아닌 남성도 긴 옷을 직접 갖추어 입는 관례를 숙지하셔야 합니다.");
        reviewDocs.push("이집트 관광유물부 Experience Egypt 관람 가이드라인");
    }
    if (safety < 10) {
        improve.push("길거리 현금/카드 도난 시 강도를 추적하기 위해 밤거리를 뛰는 것은 살상 상해를 유발하므로 금지하며, 사용차단 정지를 최우선으로 잡으십시오.");
        reviewDocs.push("외교부 영사안전콜센터 분실/도난 대처 메뉴얼");
    }

    const aiFeedback = document.getElementById("feedback-ai-text");
    aiFeedback.innerHTML = `
        <div class="report-section-p">${evalText}</div>
        <hr style="border:0; border-top:1px solid rgba(255,255,255,0.05); margin:12px 0;">
        <div class="report-bullets">
            <strong>✅ 잘한 점:</strong>
            <ul>${wellDone.map(w => `<li>${w}</li>`).join("")}</ul>
        </div>
        <div class="report-bullets" style="margin-top:10px;">
            <strong>⚠️ 보완할 점:</strong>
            <ul>${improve.map(i => `<li>${i}</li>`).join("")}</ul>
        </div>
        <div class="report-bullets" style="margin-top:10px;">
            <strong>📖 다시 정독할 외교부 공공 정보자료:</strong>
            <ul>${reviewDocs.map(d => `<li>${d}</li>`).join("")}</ul>
        </div>
    `;
}

// ==========================================================================
// Local Storage Handling & Recovery
// ==========================================================================
function saveState() {
    const dataToSave = {
        selectedCountry: state.selectedCountry,
        gameState: state.gameState,
        currentDay: state.currentDay,
        totalScore: state.totalScore,
        choicesLog: state.choicesLog,
        activeSubScenario: state.activeSubScenario,
        sortingPool: state.sortingPool,
        sortingOrdered: state.sortingOrdered,
        activeGender: state.activeGender,
        selectedBottom: state.selectedBottom,
        selectedTop: state.selectedTop,
        selectedHair: state.selectedHair
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(dataToSave));
}

function loadSavedState() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    try {
        const parsed = JSON.parse(saved);
        state.selectedCountry = parsed.selectedCountry;
        state.gameState = parsed.gameState;
        state.currentDay = parsed.currentDay;
        state.totalScore = parsed.totalScore;
        state.choicesLog = parsed.choicesLog || [];
        state.activeSubScenario = parsed.activeSubScenario;
        state.sortingPool = parsed.sortingPool || [];
        state.sortingOrdered = parsed.sortingOrdered || [];
        state.activeGender = parsed.activeGender || "female";
        state.selectedBottom = parsed.selectedBottom || "반바지";
        state.selectedTop = parsed.selectedTop || "반팔";
        state.selectedHair = parsed.selectedHair || "착용하지 않음";
    } catch (e) {
        console.error("Failed to parse saved state:", e);
    }
}

function restoreGameSession() {
    // Defensive check: Do not execute until scenarios cache is fully loaded
    if (!state.scenarios) return;

    if (state.gameState === "playing" && state.selectedCountry === "Egypt") {
        enterSimulationMode();
    } else if (state.gameState === "result" && state.selectedCountry === "Egypt") {
        enterSimulationMode();
        
        // Re-set layout state to result-state
        const layout = document.getElementById("main-layout");
        layout.className = "main-container result-state";

        const log = state.choicesLog[state.currentDay - 1];
        if (log) {
            const scenario = state.scenarios["Egypt"][state.currentDay - 1];
            if (scenario.type === "selection") {
                const choice = scenario.choices.find(c => c.id === log.currentChoiceId);
                renderEpisodeResultCard(choice.score, choice.evaluation, choice.character_reaction, choice.commentary, scenario.source_card);
            } else if (scenario.type === "wardrobe") {
                const evals = scenario.evaluations;
                let matchedEval = evals.worst;
                for (let key in evals) {
                    if (evals[key].score === log.firstScore) {
                        matchedEval = evals[key];
                        break;
                    }
                }
                renderEpisodeResultCard(log.firstScore, log.firstEval, matchedEval.character_reaction, matchedEval.commentary, scenario.source_card);
            } else if (scenario.type === "sorting" || scenario.type === "sorting_split") {
                let commentary = "";
                let reaction = "";
                if (scenario.type === "sorting") {
                    commentary = log.firstScore === 10 ? "경찰서 분실신고서와 대사관 방문 등 원칙을 완벽히 이행했습니다." : scenario.results.wrong.commentary;
                    reaction = log.firstScore === 10 ? scenario.results.perfect.commentary : "잘못된 행정 순서입니다. 필수 서류가 누락되었습니다.";
                } else {
                    const sub = scenario.sub_scenarios[state.activeSubScenario];
                    commentary = log.firstScore === 10 ? sub.results.perfect.commentary : "순서 배열에 결함이 확인되었습니다.";
                    reaction = log.firstScore === 10 ? "순서를 완벽하게 배열하여 조치 완료했습니다." : "순서 배열에 일부 오류가 있어 피드백을 받았습니다.";
                }
                renderEpisodeResultCard(log.firstScore, log.firstEval, reaction, commentary, scenario.source_card);
            }
        }
    } else if (state.gameState === "report" && state.selectedCountry === "Egypt") {
        showFinalReport();
    } else if (state.selectedCountry === "Egypt") {
        selectEgyptVisuals();
    } else {
        // Initial start-state (only full screen map)
        const layout = document.getElementById("main-layout");
        layout.className = "main-container start-state";
        
        document.getElementById("map-panel-container").classList.remove("hidden");
        document.getElementById("sim-card").classList.add("hidden");
        document.getElementById("country-info-card").classList.add("hidden");
    }
}

function resetSimulatorState() {
    localStorage.removeItem(STORAGE_KEY);
    // Reset state object
    state.selectedCountry = null;
    state.gameState = "start";
    state.currentDay = 1;
    state.totalScore = 0;
    state.choicesLog = [];
    state.activeSubScenario = null;
    state.sortingPool = [];
    state.sortingOrdered = [];
    state.activeGender = "female";
    state.selectedBottom = "반바지";
    state.selectedTop = "반팔";
    state.selectedHair = "착용하지 않음";

    // Reload page to reset all map and UI elements
    window.location.reload();
}

function resetSimulatorStateSilent() {
    localStorage.removeItem(STORAGE_KEY);
    state.selectedCountry = null;
    state.gameState = "start";
    state.currentDay = 1;
    state.totalScore = 0;
    state.choicesLog = [];
    state.activeSubScenario = null;
    state.sortingPool = [];
    state.sortingOrdered = [];
    state.activeGender = "female";
    state.selectedBottom = "반바지";
    state.selectedTop = "반팔";
    state.selectedHair = "착용하지 않음";
}
