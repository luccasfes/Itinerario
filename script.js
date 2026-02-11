// script.js - Lógica Principal OTIMIZADA PARA INDEXEDDB

// ==========================================
// FUNÇÕES DE DEBOUNCE E HELPERS
// ==========================================
function debounce(func, wait) {
    let timeout;
    return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

// CORREÇÃO: Função essencial para exibir URLs de Arquivos ou Textos
function getDisplayUrl(data) {
    if (!data) return '';
    if (typeof data === 'string') return data;
    if (data instanceof File || data instanceof Blob) {
        return URL.createObjectURL(data);
    }
    return '';
}

// ==========================================
// MOCK DATABASE (IndexedDB Helpers)
// ==========================================
const DB_KEYS = {
    TRIPS: 'nossas_viagens_trips',
    PHOTOS: 'nossas_viagens_photos',
    CHECKLIST: 'nossas_viagens_checklist',
    PLACES: 'nossas_viagens_places'
};

const initDB = () => new Promise((resolve, reject) => {
    const request = indexedDB.open('NossasViagensDB', 1);
    request.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('store')) {
            db.createObjectStore('store');
        }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

const saveLocalData = async (key, value) => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('store', 'readwrite');
        tx.objectStore('store').put(value, key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
    });
};

const getLocalData = async (key) => {
    const db = await initDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction('store', 'readonly');
        const request = tx.objectStore('store').get(key);
        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
    });
};

function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substring(2);
}

const fileToBase64 = file => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result);
    reader.onerror = error => reject(error);
});

const getCustomIcon = (iconClass = 'fa-map-marker-alt', color = '#e74c3c') => {
    return L.divIcon({
        className: 'custom-marker',
        html: `<div style="background-color: ${color}; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); border: 2px solid white; box-shadow: 2px 2px 5px rgba(0,0,0,0.4);">
                   <i class="fas ${iconClass}" style="transform: rotate(45deg); color: white; font-size: 15px;"></i>
               </div>`,
        iconSize: [34, 34], iconAnchor: [17, 34], popupAnchor: [0, -34]
    });
};

// ==========================================
// ESTADO GLOBAL & DOM
// ==========================================
let currentTrip = null;
let currentMap = null;
let markersLayer = null;
let pdfDoc = null;
let currentPage = 1;

const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const closeSidebar = document.getElementById('closeSidebar');
const mainContent = document.getElementById('mainContent');
const yearsList = document.getElementById('yearsList');
const tripContainer = document.getElementById('tripContainer');
const themeToggle = document.getElementById('themeToggle');
const backToTop = document.getElementById('backToTop');
const searchInput = document.getElementById('searchTrips');

function showNotification(message, type = 'success') {
    const container = document.getElementById('notificationContainer');
    if (!container) return;

    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    const icons = { success: 'fa-check-circle', error: 'fa-exclamation-circle', info: 'fa-info-circle' };
    
    notification.innerHTML = `
        <i class="fas ${icons[type]} notification-icon"></i>
        <div class="notification-content">
            <div class="notification-title">${type === 'success' ? 'Sucesso!' : type === 'error' ? 'Erro!' : 'Info'}</div>
            <div class="notification-message">${message}</div>
        </div>
        <button class="notification-close" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></button>
    `;
    
    container.appendChild(notification);
    setTimeout(() => { if (notification.parentElement) notification.remove(); }, 4000);
}

menuToggle.addEventListener('click', () => {
    sidebar.classList.toggle('open');
    sidebar.classList.toggle('closed');
    if (window.innerWidth > 768) {
        mainContent.classList.toggle('full-width');
        menuToggle.classList.toggle('hidden');
    }
});

closeSidebar.addEventListener('click', () => {
    sidebar.classList.add('closed');
    sidebar.classList.remove('open');
    if (window.innerWidth > 768) {
        mainContent.classList.add('full-width');
        menuToggle.classList.remove('hidden');
    }
});

themeToggle.addEventListener('click', () => {
    document.body.classList.toggle('light-mode');
    const isLight = document.body.classList.contains('light-mode');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    themeToggle.innerHTML = isLight ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
});

const savedTheme = localStorage.getItem('theme');
if (savedTheme === 'light') {
    document.body.classList.add('light-mode');
    themeToggle.innerHTML = '<i class="fas fa-sun"></i>';
}

window.addEventListener('scroll', () => {
    if (window.scrollY > 300) backToTop.classList.add('visible');
    else backToTop.classList.remove('visible');
});

backToTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

const exploreBtn = document.getElementById('exploreBtn');
if (exploreBtn) exploreBtn.addEventListener('click', () => tripContainer.scrollIntoView({ behavior: 'smooth' }));

// ==========================================
// CARREGAMENTO DE VIAGENS
// ==========================================
async function loadTrips() {
    try {
        const trips = await getLocalData(DB_KEYS.TRIPS);
        trips.sort((a, b) => b.year - a.year);
        
        const tripsByYear = {};
        let totalTrips = 0;
        
        trips.forEach((trip) => {
            const year = trip.year;
            if (!tripsByYear[year]) tripsByYear[year] = [];
            tripsByYear[year].push(trip);
            totalTrips++;
        });
        
        const totalTripsEl = document.getElementById('totalTrips');
        if (totalTripsEl) totalTripsEl.textContent = totalTrips;
        displayTrips(tripsByYear);
        
        const photos = await getLocalData(DB_KEYS.PHOTOS);
        const totalPhotosEl = document.getElementById('totalPhotos');
        if (totalPhotosEl) totalPhotosEl.textContent = photos.length;
        
    } catch (error) {
        showNotification('Erro ao carregar viagens.', 'error');
    }
}

function displayTrips(tripsByYear) {
    yearsList.innerHTML = '';
    const years = Object.keys(tripsByYear).sort((a, b) => b - a);
    
    years.forEach(year => {
        const yearDiv = document.createElement('div');
        yearDiv.className = 'year-group';
        
        const yearHeader = document.createElement('div');
        yearHeader.className = 'year-header';
        yearHeader.innerHTML = `<h3><i class="fas fa-calendar-alt"></i> ${year}</h3><span class="trip-count">${tripsByYear[year].length}</span>`;
        
        const tripsList = document.createElement('div');
        tripsList.className = 'trips-list';
        
        tripsByYear[year].forEach(trip => {
            const tripItem = document.createElement('div');
            tripItem.className = 'trip-item';
            tripItem.innerHTML = `<h4><i class="fas fa-map-marker-alt"></i> ${trip.name}</h4><p>${trip.date}</p>`;
            
            tripItem.addEventListener('click', () => {
                document.querySelectorAll('.trip-item').forEach(item => item.classList.remove('active'));
                tripItem.classList.add('active');
                displayTripDetails(trip);
                if (window.innerWidth <= 768) sidebar.classList.remove('open');
            });
            tripsList.appendChild(tripItem);
        });
        
        yearHeader.addEventListener('click', () => tripsList.classList.toggle('open'));
        if (year === years[0]) tripsList.classList.add('open');
        
        yearDiv.appendChild(yearHeader);
        yearDiv.appendChild(tripsList);
        yearsList.appendChild(yearDiv);
    });
}

if (searchInput) {
    searchInput.addEventListener('input', (e) => {
        const searchTerm = e.target.value.toLowerCase();
        const tripItems = document.querySelectorAll('.trip-item');
        tripItems.forEach(item => {
            const text = item.textContent.toLowerCase();
            item.style.display = text.includes(searchTerm) ? 'block' : 'none';
        });
    });
}

// ==========================================
// EXIBIR DETALHES (Capa Nova + Trocar PDF)
// ==========================================
async function displayTripDetails(trip) {
    currentTrip = trip;
    const people = trip.people ? trip.people.split(',').map(p => p.trim()) : ['Pessoa 1', 'Pessoa 2'];
    
    const coverUrlRender = getDisplayUrl(trip.coverData || trip.coverImage);
    const pdfUrlRender = getDisplayUrl(trip.pdfData || trip.pdfUrl);

    // Mágica da Capa: Vira um banner no Header!
    const headerStyle = coverUrlRender 
        ? `background: linear-gradient(rgba(15, 23, 42, 0.7), rgba(15, 23, 42, 0.9)), url('${coverUrlRender}') center/cover; padding: 40px 30px; border-radius: 16px; border: none; margin-bottom: 20px; box-shadow: var(--shadow-lg);`
        : ``;
    const textTitleStyle = coverUrlRender ? `color: white !important;` : ``;
    const textSubStyle = coverUrlRender ? `color: #cbd5e1 !important;` : `color: var(--text-secondary);`;
    
    tripContainer.innerHTML = `
        <div class="trip-header" style="${headerStyle}">
            <h1 class="trip-title" style="${textTitleStyle}">${trip.name} <span style="font-size: 1rem; padding: 5px 12px; background: var(--gradient-primary); color: white; border-radius: 15px; vertical-align: middle; margin-left: 10px; border: none;">${trip.category || 'Aventura'}</span></h1>
            <div style="display: flex; gap: 20px; margin-top: 15px; flex-wrap: wrap; ${textSubStyle}">
                <span><i class="fas fa-calendar"></i> ${trip.date}</span>
                <span><i class="fas fa-map-marker-alt"></i> ${trip.location}</span>
                <span><i class="fas fa-users"></i> ${people.join(', ')}</span>
            </div>
        </div>
        
        ${trip.description ? `<div class="trip-description"><p>${trip.description}</p></div>` : ''}
        
        <div class="tabs">
            <button class="tab-btn active" data-tab="itinerary"><i class="fas fa-file-pdf"></i> Itinerário</button>
            <button class="tab-btn" data-tab="checklist"><i class="fas fa-list-check"></i> Checklist</button>
            <button class="tab-btn" data-tab="map"><i class="fas fa-map"></i> Mapa</button>
            <button class="tab-btn" data-tab="photos"><i class="fas fa-images"></i> Fotos</button>
        </div>
        
        <div class="tab-content active" id="itinerary-content">
            <div style="display: flex; justify-content: flex-end; margin-bottom: 15px;">
                <input type="file" id="editPdfInput" accept=".pdf" style="display: none;">
                <button class="cta-btn secondary" id="editPdfBtn" style="padding: 8px 15px; font-size: 0.9rem; margin: 0; display: inline-flex; cursor: pointer;">
                    <i class="fas fa-sync-alt"></i> Trocar PDF
                </button>
            </div>
            
            ${pdfUrlRender ? `
                <div class="pdf-viewer">
                    <div class="pdf-controls">
                        <button id="prevPage"><i class="fas fa-chevron-left"></i></button>
                        <span>Página: <span id="pageNum">1</span> / <span id="pageCount">0</span></span>
                        <button id="nextPage"><i class="fas fa-chevron-right"></i></button>
                    </div>
                    <canvas id="pdfCanvas" style="max-width:100%; border-radius: 8px;"></canvas>
                </div>
            ` : `<div class="welcome-message"><i class="fas fa-file-pdf"></i><p>Nenhum itinerário em PDF adicionado.</p></div>`}
        </div>
        
        <div class="tab-content" id="checklist-content">
            <div class="checklist-container">
                <div class="checklist-header">
                    <h2><i class="fas fa-suitcase"></i> O que levar</h2>
                    <button class="submit-btn" id="addItemBtn" style="width: auto; padding: 10px 20px;"><i class="fas fa-plus"></i> Adicionar</button>
                </div>
                <div class="checklist-stats" id="checklistStats"></div>
                <div id="checklistSections"></div>
            </div>
        </div>
        
        <div class="tab-content" id="map-content">
            <div style="background: var(--bg-tertiary); padding: 15px; border-radius: 8px; margin-bottom: 15px; border: 1px solid var(--glass-border); display: flex; gap: 15px; align-items: center; flex-wrap: wrap; position: relative; z-index: 1000;">
                <select id="markerIcon" style="padding: 10px; border-radius: 6px; border: 1px solid var(--glass-border); background: var(--bg-primary); color: var(--text-primary); cursor: pointer;">
                    <option value="fa-map-marker-alt">📍 Padrão</option>
                    <option value="fa-utensils">🍔 Restaurante</option>
                    <option value="fa-bed">🏨 Hospedagem</option>
                    <option value="fa-camera">📸 Ponto Turístico</option>
                    <option value="fa-tree">🌳 Parque</option>
                    <option value="fa-heart">❤️ Lugar Especial</option>
                </select>
                <input type="color" id="markerColor" value="#e74c3c" style="height: 40px; width: 50px; border: none; cursor: pointer; border-radius: 6px; padding: 0;">
                <div id="mapSearchContainer" style="flex: 1; position: relative; min-width: 200px;">
                    <input type="text" id="newPlaceInput" autocomplete="off" placeholder="Buscar lugar (ex: Torre Eiffel)..." style="width: 100%; padding: 12px; border-radius: 6px; border: 1px solid var(--glass-border); background: var(--bg-primary); color: var(--text-primary);">
                </div>
                <button id="addPlaceBtn" class="submit-btn" style="width: auto; margin: 0; padding: 12px 25px;"><i class="fas fa-search"></i> Buscar</button>
            </div>
            <div id="placesList" style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 15px;"></div>
            <div id="map" style="height: 500px; border-radius: var(--border-radius-md); z-index: 1;"></div>
        </div>
        
        <div class="tab-content" id="photos-content">
            <button class="submit-btn" id="addPhotoBtn" style="width: auto; margin-bottom: 20px;"><i class="fas fa-plus"></i> Adicionar Fotos</button>
            <div class="gallery" id="gallery"></div>
        </div>
        
        <button class="submit-btn" id="deleteTripBtn" style="background: #ef4444; margin-top: 30px;"><i class="fas fa-trash"></i> Deletar Viagem</button>
    `;
    
    tripContainer.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Tabs
    const tabBtns = tripContainer.querySelectorAll('.tab-btn');
    const tabContents = tripContainer.querySelectorAll('.tab-content');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`${btn.dataset.tab}-content`).classList.add('active');
            
            if (btn.dataset.tab === 'map') initMapAndPlaces(trip);
            else if (btn.dataset.tab === 'checklist') loadChecklist(trip.id, people);
        });
    });
    
    // Trocar PDF Listener
    const editPdfBtn = document.getElementById('editPdfBtn');
    const editPdfInput = document.getElementById('editPdfInput');
    if (editPdfBtn && editPdfInput) {
        editPdfBtn.addEventListener('click', () => editPdfInput.click());
        editPdfInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            editPdfBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Atualizando...';
            
            let trips = await getLocalData(DB_KEYS.TRIPS);
            const tripIndex = trips.findIndex(t => t.id === trip.id);
            if (tripIndex !== -1) {
                trips[tripIndex].pdfData = file;
                await saveLocalData(DB_KEYS.TRIPS, trips);
                showNotification('Itinerário PDF atualizado!', 'success');
                displayTripDetails(trips[tripIndex]); // Recarrega a viagem com o novo PDF
            }
        });
    }

    if (pdfUrlRender) loadPDF(pdfUrlRender);
    await loadPhotos(trip.id);
    
    // Botões
    const addPhotoBtn = document.getElementById('addPhotoBtn');
    if (addPhotoBtn) addPhotoBtn.addEventListener('click', () => document.getElementById('addPhotosModal').classList.add('active'));
    
    const addItemBtn = document.getElementById('addItemBtn');
    if (addItemBtn) {
        addItemBtn.addEventListener('click', () => {
            document.getElementById('itemCategory').innerHTML = `
                <option value="comum">📦 Ambos</option>
                <option value="person1">👤 ${people[0]}</option>
                <option value="person2">👤 ${people[1]}</option>
            `;
            document.getElementById('addItemModal').classList.add('active');
        });
    }
    
    const deleteTripBtn = document.getElementById('deleteTripBtn');
    if (deleteTripBtn) {
        deleteTripBtn.addEventListener('click', async () => {
            if (confirm('Tem certeza que deseja deletar esta viagem para sempre?')) {
                let trips = await getLocalData(DB_KEYS.TRIPS);
                trips = trips.filter(t => t.id !== trip.id);
                await saveLocalData(DB_KEYS.TRIPS, trips);
                
                let items = await getLocalData(DB_KEYS.CHECKLIST);
                items = items.filter(i => i.tripId !== trip.id);
                await saveLocalData(DB_KEYS.CHECKLIST, items);
                
                let photos = await getLocalData(DB_KEYS.PHOTOS);
                photos = photos.filter(p => p.tripId !== trip.id);
                await saveLocalData(DB_KEYS.PHOTOS, photos);

                let places = await getLocalData(DB_KEYS.PLACES);
                places = places.filter(p => p.tripId !== trip.id);
                await saveLocalData(DB_KEYS.PLACES, places);
                
                showNotification('Viagem arquivada/deletada com sucesso!');
                tripContainer.innerHTML = `<div class="welcome-message"><i class="fas fa-trash-alt" style="font-size: 4rem; color: var(--text-tertiary); margin-bottom: 20px;"></i><h2>Aventura Excluída</h2><p>Selecione outra aventura no menu lateral</p></div>`;
                currentMap = null;
                loadTrips();
            }
        });
    }

    setupAddPlaceFeature(trip);
}

// ==========================================
// MAPAS & LOCAIS PERSONALIZADOS
// ==========================================
async function initMapAndPlaces(trip) {
    const mapDiv = document.getElementById('map');
    if (!mapDiv) return;

    if (currentMap) { currentMap.remove(); currentMap = null; }

    currentMap = L.map('map');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(currentMap);
    markersLayer = L.layerGroup().addTo(currentMap);

    const allPlaces = await getLocalData(DB_KEYS.PLACES);
    const tripPlaces = allPlaces.filter(p => p.tripId === trip.id);

    if (tripPlaces.length === 0) {
        try {
            const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(trip.location)}&limit=1`);
            const data = await res.json();
            if (data && data.features.length > 0) {
                const lat = data.features[0].geometry.coordinates[1];
                const lon = data.features[0].geometry.coordinates[0];
                currentMap.setView([lat, lon], 12);
                L.marker([lat, lon]).addTo(markersLayer).bindPopup(`<b>${trip.location}</b>`).openPopup();
            } else { currentMap.setView([-15.7801, -47.9292], 4); }
        } catch(e) { currentMap.setView([-15.7801, -47.9292], 4); }
    } else {
        tripPlaces.forEach(p => {
            L.marker([p.lat, p.lon], { icon: getCustomIcon(p.icon, p.color) }).addTo(markersLayer).bindPopup(`<b>${p.name}</b>`);
        });
        currentMap.setView([tripPlaces[0].lat, tripPlaces[0].lon], 14);
    }
    renderPlacesList(tripPlaces);
}

function setupAddPlaceFeature(trip) {
    const input = document.getElementById('newPlaceInput');
    const btn = document.getElementById('addPlaceBtn');
    const container = document.getElementById('mapSearchContainer');
    
    if (!input || !btn || !container) return;

    let box = document.getElementById('suggestionsBox');
    if (!box) {
        box = document.createElement('div');
        box.id = 'suggestionsBox';
        box.style.cssText = 'position: absolute; top: calc(100% + 5px); left: 0; width: 100%; background: var(--bg-primary); border: 1px solid var(--glass-border); border-radius: 8px; z-index: 9999; display: none; box-shadow: var(--shadow-xl); max-height: 250px; overflow-y: auto;';
        container.appendChild(box);
    }

    const newInput = input.cloneNode(true);
    input.parentNode.replaceChild(newInput, input);

    newInput.addEventListener('input', debounce(async (e) => {
        const val = e.target.value.trim();
        if (val.length < 3) { box.style.display = 'none'; return; }
        
        try {
            const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(val + ', ' + trip.location)}&limit=5`);
            const data = await res.json();
            box.innerHTML = '';
            
            if (data.features && data.features.length > 0) {
                box.style.display = 'block';
                data.features.forEach(f => {
                    const item = document.createElement('div');
                    item.style.cssText = 'padding: 12px 15px; cursor: pointer; border-bottom: 1px solid var(--glass-border); color: var(--text-primary); transition: background 0.2s; background: var(--bg-primary);';
                    item.innerHTML = `<strong>${f.properties.name || val}</strong> <br><small style="color:var(--text-tertiary)">${f.properties.city || f.properties.state || ''}</small>`;
                    
                    item.addEventListener('mouseenter', () => item.style.background = 'var(--bg-tertiary)');
                    item.addEventListener('mouseleave', () => item.style.background = 'var(--bg-primary)');
                    
                    item.addEventListener('click', async () => {
                        box.style.display = 'none'; 
                        newInput.value = '';
                        const places = await getLocalData(DB_KEYS.PLACES);
                        places.push({
                            id: generateId(), tripId: trip.id, name: f.properties.name || val,
                            lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
                            icon: document.getElementById('markerIcon').value, color: document.getElementById('markerColor').value
                        });
                        await saveLocalData(DB_KEYS.PLACES, places);
                        showNotification('Local salvo no mapa!', 'success');
                        initMapAndPlaces(trip);
                    });
                    box.appendChild(item);
                });
            } else { box.style.display = 'none'; }
        } catch(err) { console.error('Erro na busca', err); }
    }, 500));

    btn.onclick = async () => {
        const val = newInput.value.trim();
        if(!val) return;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
        box.style.display = 'none';
        try {
            const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(val + ', ' + trip.location)}&limit=1`);
            const data = await res.json();
            if (data.features && data.features.length > 0) {
                const f = data.features[0];
                const places = await getLocalData(DB_KEYS.PLACES);
                places.push({
                    id: generateId(), tripId: trip.id, name: f.properties.name || val,
                    lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
                    icon: document.getElementById('markerIcon').value, color: document.getElementById('markerColor').value
                });
                await saveLocalData(DB_KEYS.PLACES, places);
                newInput.value = '';
                showNotification('Local salvo no mapa!', 'success');
                initMapAndPlaces(trip);
            } else { showNotification('Não encontramos este local na região.', 'error'); }
        } catch(e) { showNotification('Erro na busca.', 'error'); } 
        finally { btn.innerHTML = '<i class="fas fa-search"></i> Buscar'; }
    };
    
    document.addEventListener('click', (e) => {
        if (e.target !== newInput && !box.contains(e.target)) box.style.display = 'none';
    });
}

async function renderPlacesList(places) {
    const listDiv = document.getElementById('placesList');
    listDiv.innerHTML = '';
    places.forEach(p => {
        const badge = document.createElement('div');
        badge.style.cssText = `background: ${p.color}; color: white; padding: 6px 15px; border-radius: 20px; font-size: 0.9rem; display: flex; align-items: center; gap: 10px; cursor: pointer; box-shadow: var(--shadow-sm); transition: transform 0.2s;`;
        badge.innerHTML = `<span><i class="fas ${p.icon}"></i> ${p.name}</span> <button class="del-place" style="background: rgba(0,0,0,0.2); border: none; color: white; width: 22px; height: 22px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center;"><i class="fas fa-times" style="font-size:10px;"></i></button>`;
        
        badge.querySelector('.del-place').addEventListener('click', async (e) => {
            e.stopPropagation(); 
            let allPlaces = await getLocalData(DB_KEYS.PLACES);
            allPlaces = allPlaces.filter(place => place.id !== p.id);
            await saveLocalData(DB_KEYS.PLACES, allPlaces);
            showNotification('Local removido.', 'info');
            initMapAndPlaces(currentTrip);
        });
        
        badge.addEventListener('click', () => {
            currentMap.setView([p.lat, p.lon], 16);
            badge.style.transform = 'scale(0.95)';
            setTimeout(() => badge.style.transform = 'scale(1)', 150);
        });
        listDiv.appendChild(badge);
    });
}

// ==========================================
// OUTRAS TABS E MODAIS
// ==========================================

// CORREÇÃO: Consertado o carregamento do PDFJS
async function loadPDF(url) {
    const pdfjsLib = window.pdfjsLib || window['pdfjs-dist/build/pdf'];
    if (!pdfjsLib) {
        showNotification('Erro: Biblioteca de PDF não encontrada.', 'error');
        return;
    }
    
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    try {
        pdfDoc = await pdfjsLib.getDocument(url).promise;
        document.getElementById('pageCount').textContent = pdfDoc.numPages;
        currentPage = 1;
        renderPage(currentPage);
        
        const prevBtn = document.getElementById('prevPage');
        const nextBtn = document.getElementById('nextPage');
        if (prevBtn) prevBtn.onclick = () => { if (currentPage > 1) { currentPage--; renderPage(currentPage); } };
        if (nextBtn) nextBtn.onclick = () => { if (currentPage < pdfDoc.numPages) { currentPage++; renderPage(currentPage); } };
    } catch (error) {
        console.error("Erro ao carregar PDF:", error);
    }
}

async function renderPage(num, scale = 1.5) {
    if (!pdfDoc) return;
    const canvas = document.getElementById('pdfCanvas');
    if (!canvas) return; // CORREÇÃO: Impede crash caso o usuário mude de aba antes de renderizar
    
    const page = await pdfDoc.getPage(num);
    const viewport = page.getViewport({ scale });
    canvas.height = viewport.height;
    canvas.width = viewport.width;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
    document.getElementById('pageNum').textContent = num;
}

async function loadChecklist(tripId, people) {
    try {
        const allItems = await getLocalData(DB_KEYS.CHECKLIST);
        const tripItemsArray = allItems.filter(item => item.tripId === tripId);
        const items = { comum: [], person1: [], person2: [] };
        let total = 0, checkedCount = 0;
        
        tripItemsArray.forEach((item) => {
            if (items[item.category]) {
                items[item.category].push(item);
                total++;
                if (item.checked) checkedCount++;
            }
        });
        
        const percentage = total > 0 ? Math.round((checkedCount / total) * 100) : 0;
        document.getElementById('checklistStats').innerHTML = `<span><i class="fas fa-tasks"></i> ${checkedCount} / ${total} completos</span><span><i class="fas fa-chart-pie"></i> ${percentage}%</span>`;
        
        const sectionsDiv = document.getElementById('checklistSections');
        sectionsDiv.innerHTML = '';
        
        const sections = [
            { key: 'comum', title: `📦 Itens Comuns` },
            { key: 'person1', title: `👤 ${people[0]}` },
            { key: 'person2', title: `👤 ${people[1]}` }
        ];
        
        sections.forEach(section => {
            const sectionItems = items[section.key];
            const sectionChecked = sectionItems.filter(i => i.checked).length;
            const sectionDiv = document.createElement('div');
            sectionDiv.className = 'checklist-section';
            
            sectionDiv.innerHTML = `
                <div class="section-header"><div class="section-title">${section.title}</div><div>${sectionChecked} / ${sectionItems.length}</div></div>
                <div class="checklist-items" id="${section.key}-items"></div>
            `;
            sectionsDiv.appendChild(sectionDiv);
            
            const itemsContainer = document.getElementById(`${section.key}-items`);
            if (sectionItems.length === 0) {
                itemsContainer.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 20px;">Nenhum item</p>';
            } else {
                sectionItems.forEach(item => {
                    const itemDiv = document.createElement('div');
                    itemDiv.className = `checklist-item ${item.checked ? 'checked' : ''}`;
                    itemDiv.innerHTML = `
                        <input type="checkbox" class="item-checkbox" ${item.checked ? 'checked' : ''} data-id="${item.id}">
                        <span class="item-text">${item.name}</span>
                        <button class="delete-item-btn" data-id="${item.id}" style="background: var(--danger-color, #e74c3c); color:white; border:none; border-radius:5px; padding:6px 10px; cursor:pointer;"><i class="fas fa-trash"></i></button>
                    `;
                    
                    itemDiv.querySelector('.item-checkbox').addEventListener('change', async (e) => {
                        let currentItems = await getLocalData(DB_KEYS.CHECKLIST);
                        const index = currentItems.findIndex(i => i.id === item.id);
                        if (index !== -1) {
                            currentItems[index].checked = e.target.checked;
                            await saveLocalData(DB_KEYS.CHECKLIST, currentItems);
                            loadChecklist(tripId, people);
                        }
                    });
                    
                    itemDiv.querySelector('.delete-item-btn').addEventListener('click', async () => {
                        let currentItems = await getLocalData(DB_KEYS.CHECKLIST);
                        currentItems = currentItems.filter(i => i.id !== item.id);
                        await saveLocalData(DB_KEYS.CHECKLIST, currentItems);
                        loadChecklist(tripId, people);
                    });
                    itemsContainer.appendChild(itemDiv);
                });
            }
        });
    } catch (error) {}
}

async function loadPhotos(tripId) {
    const gallery = document.getElementById('gallery');
    if (!gallery) return;
    
    try {
        const allPhotos = await getLocalData(DB_KEYS.PHOTOS);
        const tripPhotos = allPhotos
            .filter(p => p.tripId === tripId)
            .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
        
        gallery.innerHTML = '';
        
        if (tripPhotos.length === 0) {
            gallery.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 40px;">Nenhuma foto ainda</p>';
        } else {
            tripPhotos.forEach((photo) => {
                const photoDiv = document.createElement('div');
                photoDiv.className = 'gallery-item';
                photoDiv.style.position = 'relative'; // Necessário para a lixeira ficar por cima
                
                photoDiv.innerHTML = `<img src="${photo.url}" alt="Foto" style="width:100%; height:100%; object-fit:cover; border-radius: 8px;">`;
                
                // Criar botão de deletar (Lixeira)
                const delBtn = document.createElement('button');
                delBtn.innerHTML = '<i class="fas fa-trash"></i>';
                delBtn.style.cssText = 'position: absolute; top: 8px; right: 8px; background: rgba(239, 68, 68, 0.9); color: white; border: none; border-radius: 50%; width: 32px; height: 32px; cursor: pointer; display: flex; align-items: center; justify-content: center; opacity: 0; transition: all 0.2s; box-shadow: 0 2px 5px rgba(0,0,0,0.3);';
                
                // Mostrar a lixeira só quando passar o mouse
                photoDiv.addEventListener('mouseenter', () => delBtn.style.opacity = '1');
                photoDiv.addEventListener('mouseleave', () => delBtn.style.opacity = '0');
                
                delBtn.addEventListener('click', async (e) => {
                    e.stopPropagation(); // Impede a foto de abrir quando clica na lixeira
                    if (confirm('Tem certeza que deseja apagar esta foto?')) {
                        let currentPhotos = await getLocalData(DB_KEYS.PHOTOS);
                        currentPhotos = currentPhotos.filter(p => p.id !== photo.id);
                        await saveLocalData(DB_KEYS.PHOTOS, currentPhotos);
                        showNotification('Foto apagada.', 'info');
                        loadPhotos(tripId);
                        
                        // Atualiza o contador de fotos na barra lateral
                        const totalPhotosEl = document.getElementById('totalPhotos');
                        if (totalPhotosEl) totalPhotosEl.textContent = currentPhotos.length;
                    }
                });
                
                photoDiv.appendChild(delBtn);

                // Abre a foto se clicar nela (e não na lixeira)
                photoDiv.addEventListener('click', () => {
                    const win = window.open();
                    win.document.write(`<iframe src="${photo.url}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                });
                
                gallery.appendChild(photoDiv);
            });
        }
    } catch (error) {}
}

// Modais
const modals = ['addTripModal', 'addPhotosModal', 'addItemModal'];
modals.forEach(modalId => {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const closeBtn = modal.querySelector('.close-modal');
    if (closeBtn) closeBtn.addEventListener('click', () => modal.classList.remove('active'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('active'); });
});

document.getElementById('addTripBtn').addEventListener('click', () => document.getElementById('addTripModal').classList.add('active'));

document.getElementById('addTripForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const tripName = document.getElementById('tripName').value;
    const tripYear = parseInt(document.getElementById('tripYear').value);
    const rawDate = document.getElementById('tripDate').value;
    const tripDescription = document.getElementById('tripDescription').value;
    const tripLocation = document.getElementById('tripLocation').value;
    const tripPeople = document.getElementById('tripPeople').value;
    const tripPdf = document.getElementById('tripPdf').files[0];
    const tripPdfUrl = document.getElementById('tripPdfUrl').value;
    const tripCoverImage = document.getElementById('tripCoverImage').files[0];
    const tripCoverUrl = document.getElementById('tripCoverUrl').value;
    
    // Converte a data do calendário (AAAA-MM-DD) para BR (DD/MM/AAAA)
    let formattedDate = rawDate;
    if (rawDate.includes('-') && rawDate.length === 10) {
        const [year, month, day] = rawDate.split('-');
        formattedDate = `${day}/${month}/${year}`;
    }

    try {
        let pdfUrl = tripPdfUrl;
        let coverImage = tripCoverUrl;
        
        if (tripPdf) pdfUrl = await fileToBase64(tripPdf);
        if (tripCoverImage) coverImage = await fileToBase64(tripCoverImage);
        
        const newTrip = {
            id: generateId(),
            name: tripName,
            year: tripYear,
            date: formattedDate, // Usa a data formatada
            description: tripDescription,
            location: tripLocation,
            people: tripPeople,
            pdfUrl: pdfUrl || '',
            coverImage: coverImage || '',
            createdAt: new Date().toISOString()
        };
        
        const trips = await getLocalData(DB_KEYS.TRIPS);
        trips.push(newTrip);
        
        await saveLocalData(DB_KEYS.TRIPS, trips);
        showNotification('Viagem adicionada com sucesso!');
        document.getElementById('addTripModal').classList.remove('active');
        document.getElementById('addTripForm').reset();
        loadTrips();

    } catch (error) { showNotification('Erro ao adicionar viagem.', 'error'); }
});

document.getElementById('uploadPhotosBtn').addEventListener('click', async () => {
    const files = document.getElementById('photosInput').files;
    if (files.length === 0 || !currentTrip) { showNotification('Selecione fotos e uma viagem', 'error'); return; }
    
    const progress = document.getElementById('uploadProgress');
    const fill = document.getElementById('progressFill');
    const text = document.getElementById('progressText');
    const btn = document.getElementById('uploadPhotosBtn');
    
    if(progress) progress.style.display = 'block';
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
    btn.disabled = true;
    
    try {
        let photos = await getLocalData(DB_KEYS.PHOTOS);
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const base64Url = await fileToBase64(file);
            
            photos.push({ id: generateId(), tripId: currentTrip.id, url: base64Url, uploadedAt: new Date().toISOString() });
            
            const percent = ((i + 1) / files.length) * 100;
            if(fill) fill.style.width = percent + '%';
            if(text) text.textContent = `${i + 1} / ${files.length}`;
        }
        
        await saveLocalData(DB_KEYS.PHOTOS, photos);
        showNotification('Fotos enviadas!');
        document.getElementById('addPhotosModal').classList.remove('active');
        document.getElementById('photosInput').value = '';
        if(progress) progress.style.display = 'none';
        if(fill) fill.style.width = '0%';
        btn.innerHTML = '<i class="fas fa-upload"></i> Iniciar Upload';
        btn.disabled = false;
        
        loadPhotos(currentTrip.id);
        loadTrips();

    } catch (error) {
        showNotification('Erro ao salvar foto.', 'error');
        btn.innerHTML = '<i class="fas fa-upload"></i> Iniciar Upload';
        btn.disabled = false;
    }
});

const browsePhotosBtn = document.getElementById('browsePhotos');
if(browsePhotosBtn) browsePhotosBtn.addEventListener('click', () => document.getElementById('photosInput').click());

const addItemForm = document.getElementById('addItemForm');
if (addItemForm) {
    addItemForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentTrip) { showNotification('Selecione uma viagem', 'error'); return; }
        
        const itemName = document.getElementById('itemName').value;
        const itemCategory = document.getElementById('itemCategory').value;
        
        try {
            const items = await getLocalData(DB_KEYS.CHECKLIST);
            items.push({ id: generateId(), tripId: currentTrip.id, name: itemName, category: itemCategory, checked: false, createdAt: new Date().toISOString() });
            await saveLocalData(DB_KEYS.CHECKLIST, items);
            
            showNotification('Item adicionado!');
            document.getElementById('addItemModal').classList.remove('active');
            document.getElementById('addItemForm').reset();
            
            const people = currentTrip.people ? currentTrip.people.split(',').map(p => p.trim()) : ['Pessoa 1', 'Pessoa 2'];
            loadChecklist(currentTrip.id, people);
        } catch(error) { showNotification('Erro ao adicionar item.', 'error'); }
    });
}

window.addEventListener('resize', () => { if (window.innerWidth > 768) sidebar.classList.remove('open'); });

loadTrips();