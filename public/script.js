// script.js - LÓGICA PRINCIPAL (FIREBASE FIRESTORE E STORAGE)

// 1. Importações do Firebase
import { db, storage } from './firebase-config.js';
import { collection, addDoc, getDocs, deleteDoc, doc, updateDoc, query, where } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';

// ==========================================
// FUNÇÕES UTILITÁRIAS
// ==========================================
function debounce(func, wait) {
    let timeout;
    return function(...args) {
        clearTimeout(timeout);
        timeout = setTimeout(() => func.apply(this, args), wait);
    };
}

// Helper para fazer upload de arquivos pro Firebase Storage
async function uploadFileToStorage(file, pathFolder) {
    if (!file) return null;
    // Cria um nome único para não sobrescrever
    const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`;
    const storageRef = ref(storage, `${pathFolder}/${fileName}`);
    await uploadBytes(storageRef, file);
    return await getDownloadURL(storageRef);
}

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

// Listeners básicos da UI...
menuToggle.addEventListener('click', () => {
    sidebar.classList.toggle('open'); sidebar.classList.toggle('closed');
    if (window.innerWidth > 768) { mainContent.classList.toggle('full-width'); menuToggle.classList.toggle('hidden'); }
});

closeSidebar.addEventListener('click', () => {
    sidebar.classList.add('closed'); sidebar.classList.remove('open');
    if (window.innerWidth > 768) { mainContent.classList.add('full-width'); menuToggle.classList.remove('hidden'); }
});

themeToggle.addEventListener('click', () => {
    document.body.classList.toggle('light-mode');
    const isLight = document.body.classList.contains('light-mode');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    themeToggle.innerHTML = isLight ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
});

if (localStorage.getItem('theme') === 'light') {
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
// CARREGAMENTO DE VIAGENS (FIRESTORE)
// ==========================================
async function loadTrips() {
    try {
        const querySnapshot = await getDocs(collection(db, "trips"));
        let trips = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        // Ordena por ano (descrescente)
        trips.sort((a, b) => b.year - a.year);
        
        const tripsByYear = {};
        let totalTrips = trips.length;
        
        trips.forEach((trip) => {
            if (!tripsByYear[trip.year]) tripsByYear[trip.year] = [];
            tripsByYear[trip.year].push(trip);
        });
        
        const totalTripsEl = document.getElementById('totalTrips');
        if (totalTripsEl) totalTripsEl.textContent = totalTrips;
        displayTrips(tripsByYear);
        
        // Pegar total de fotos
        const photosSnapshot = await getDocs(collection(db, "photos"));
        const totalPhotosEl = document.getElementById('totalPhotos');
        if (totalPhotosEl) totalPhotosEl.textContent = photosSnapshot.docs.length;
        
    } catch (error) {
        console.error(error);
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
        document.querySelectorAll('.trip-item').forEach(item => {
            item.style.display = item.textContent.toLowerCase().includes(searchTerm) ? 'block' : 'none';
        });
    });
}

// ==========================================
// EXIBIR DETALHES DA VIAGEM
// ==========================================
async function displayTripDetails(trip) {
    currentTrip = trip;
    const people = trip.people ? trip.people.split(',').map(p => p.trim()) : ['Pessoa 1', 'Pessoa 2'];
    
    // Agora só pegamos as URLs que vieram do Firestore
    const coverUrlRender = trip.coverImage || '';
    const pdfUrlRender = trip.pdfUrl || '';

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
    
    // Trocar PDF
    const editPdfBtn = document.getElementById('editPdfBtn');
    const editPdfInput = document.getElementById('editPdfInput');
    if (editPdfBtn && editPdfInput) {
        editPdfBtn.addEventListener('click', () => editPdfInput.click());
        editPdfInput.addEventListener('change', async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            editPdfBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Atualizando...';
            try {
                const newUrl = await uploadFileToStorage(file, 'pdfs');
                await updateDoc(doc(db, "trips", trip.id), { pdfUrl: newUrl });
                showNotification('Itinerário PDF atualizado!', 'success');
                trip.pdfUrl = newUrl;
                displayTripDetails(trip);
            } catch (err) {
                showNotification('Erro ao atualizar PDF.', 'error');
                editPdfBtn.innerHTML = '<i class="fas fa-sync-alt"></i> Trocar PDF';
            }
        });
    }

    if (pdfUrlRender) loadPDF(pdfUrlRender);
    await loadPhotos(trip.id);
    
    // Modais e Botões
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
    
    // Deletar Viagem Inteira do Firestore
    const deleteTripBtn = document.getElementById('deleteTripBtn');
    if (deleteTripBtn) {
        deleteTripBtn.addEventListener('click', async () => {
            if (confirm('Tem certeza que deseja deletar esta viagem para sempre?')) {
                try {
                    await deleteDoc(doc(db, "trips", trip.id));
                    showNotification('Viagem deletada com sucesso!');
                    tripContainer.innerHTML = `<div class="welcome-message"><i class="fas fa-trash-alt" style="font-size: 4rem; color: var(--text-tertiary); margin-bottom: 20px;"></i><h2>Aventura Excluída</h2><p>Selecione outra aventura no menu lateral</p></div>`;
                    currentMap = null;
                    loadTrips();
                } catch(err) {
                    showNotification('Erro ao deletar.', 'error');
                }
            }
        });
    }

    setupAddPlaceFeature(trip);
}

// ==========================================
// MAPAS E LOCAIS
// ==========================================
async function initMapAndPlaces(trip) {
    const mapDiv = document.getElementById('map');
    if (!mapDiv) return;
    if (currentMap) { currentMap.remove(); currentMap = null; }

    currentMap = L.map('map');
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(currentMap);
    markersLayer = L.layerGroup().addTo(currentMap);

    const q = query(collection(db, "places"), where("tripId", "==", trip.id));
    const querySnapshot = await getDocs(q);
    const tripPlaces = querySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));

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
                        await addDoc(collection(db, "places"), {
                            tripId: trip.id, name: f.properties.name || val,
                            lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
                            icon: document.getElementById('markerIcon').value, color: document.getElementById('markerColor').value
                        });
                        showNotification('Local salvo no mapa!', 'success');
                        initMapAndPlaces(trip);
                    });
                    box.appendChild(item);
                });
            } else { box.style.display = 'none'; }
        } catch(err) { console.error(err); }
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
                await addDoc(collection(db, "places"), {
                    tripId: trip.id, name: f.properties.name || val,
                    lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
                    icon: document.getElementById('markerIcon').value, color: document.getElementById('markerColor').value
                });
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

function renderPlacesList(places) {
    const listDiv = document.getElementById('placesList');
    listDiv.innerHTML = '';
    places.forEach(p => {
        const badge = document.createElement('div');
        badge.style.cssText = `background: ${p.color}; color: white; padding: 6px 15px; border-radius: 20px; font-size: 0.9rem; display: flex; align-items: center; gap: 10px; cursor: pointer; box-shadow: var(--shadow-sm); transition: transform 0.2s;`;
        badge.innerHTML = `<span><i class="fas ${p.icon}"></i> ${p.name}</span> <button class="del-place" style="background: rgba(0,0,0,0.2); border: none; color: white; width: 22px; height: 22px; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center;"><i class="fas fa-times" style="font-size:10px;"></i></button>`;
        
        badge.querySelector('.del-place').addEventListener('click', async (e) => {
            e.stopPropagation(); 
            await deleteDoc(doc(db, "places", p.id));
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
// TABS: PDF, CHECKLIST, FOTOS
// ==========================================
async function loadPDF(url) {
    const pdfjsLib = window.pdfjsLib || window['pdfjs-dist/build/pdf'];
    if (!pdfjsLib) return;
    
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
    } catch (error) { console.error("Erro PDF", error); }
}

async function renderPage(num, scale = 1.5) {
    if (!pdfDoc) return;
    const canvas = document.getElementById('pdfCanvas');
    if (!canvas) return;
    
    const page = await pdfDoc.getPage(num);
    const viewport = page.getViewport({ scale });
    canvas.height = viewport.height;
    canvas.width = viewport.width;
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: viewport }).promise;
    document.getElementById('pageNum').textContent = num;
}

async function loadChecklist(tripId, people) {
    try {
        const q = query(collection(db, "checklist"), where("tripId", "==", tripId));
        const querySnapshot = await getDocs(q);
        const tripItemsArray = querySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));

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
        const sections = [ { key: 'comum', title: `📦 Itens Comuns` }, { key: 'person1', title: `👤 ${people[0]}` }, { key: 'person2', title: `👤 ${people[1]}` } ];
        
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
                        await updateDoc(doc(db, "checklist", item.id), { checked: e.target.checked });
                        loadChecklist(tripId, people);
                    });
                    
                    itemDiv.querySelector('.delete-item-btn').addEventListener('click', async () => {
                        await deleteDoc(doc(db, "checklist", item.id));
                        loadChecklist(tripId, people);
                    });
                    itemsContainer.appendChild(itemDiv);
                });
            }
        });
    } catch (error) { console.error("Erro Checklist", error); }
}

async function loadPhotos(tripId) {
    const gallery = document.getElementById('gallery');
    if (!gallery) return;
    
    try {
        const q = query(collection(db, "photos"), where("tripId", "==", tripId));
        const querySnapshot = await getDocs(q);
        // Pega fotos e ordena no JS por data de upload
        let tripPhotos = querySnapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        tripPhotos.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
        
        gallery.innerHTML = '';
        
        if (tripPhotos.length === 0) {
            gallery.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 40px;">Nenhuma foto ainda</p>';
        } else {
            tripPhotos.forEach((photo) => {
                const photoDiv = document.createElement('div');
                photoDiv.className = 'gallery-item';
                photoDiv.style.position = 'relative';
                
                photoDiv.innerHTML = `<img src="${photo.url}" alt="Foto" style="width:100%; height:100%; object-fit:cover; border-radius: 8px;">`;
                
                const delBtn = document.createElement('button');
                delBtn.innerHTML = '<i class="fas fa-trash"></i>';
                delBtn.style.cssText = 'position: absolute; top: 8px; right: 8px; background: rgba(239, 68, 68, 0.9); color: white; border: none; border-radius: 50%; width: 32px; height: 32px; cursor: pointer; display: flex; align-items: center; justify-content: center; opacity: 0; transition: all 0.2s; box-shadow: 0 2px 5px rgba(0,0,0,0.3);';
                
                photoDiv.addEventListener('mouseenter', () => delBtn.style.opacity = '1');
                photoDiv.addEventListener('mouseleave', () => delBtn.style.opacity = '0');
                
                delBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (confirm('Tem certeza que deseja apagar esta foto?')) {
                        await deleteDoc(doc(db, "photos", photo.id));
                        // Nota: não apaga do Storage automático aqui pra simplificar, mas limpa a tela perfeitamente.
                        showNotification('Foto apagada.', 'info');
                        loadPhotos(tripId);
                    }
                });
                
                photoDiv.appendChild(delBtn);
                photoDiv.addEventListener('click', () => {
                    const win = window.open();
                    win.document.write(`<iframe src="${photo.url}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%;" allowfullscreen></iframe>`);
                });
                gallery.appendChild(photoDiv);
            });
        }
    } catch (error) { console.error("Erro Fotos", error); }
}

// ==========================================
// MODAIS DE INSERÇÃO
// ==========================================
const modals = ['addTripModal', 'addPhotosModal', 'addItemModal'];
modals.forEach(modalId => {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    const closeBtn = modal.querySelector('.close-modal');
    if (closeBtn) closeBtn.addEventListener('click', () => modal.classList.remove('active'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('active'); });
});

document.getElementById('addTripBtn').addEventListener('click', () => document.getElementById('addTripModal').classList.add('active'));

// Adicionar Nova Viagem
document.getElementById('addTripForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnSalvar = e.target.querySelector('button[type="submit"]');
    btnSalvar.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
    btnSalvar.disabled = true;

    try {
        const tripName = document.getElementById('tripName').value;
        const tripYear = parseInt(document.getElementById('tripYear').value);
        let rawDate = document.getElementById('tripDate').value;
        if (rawDate.includes('-') && rawDate.length === 10) {
            const [y, m, d] = rawDate.split('-'); rawDate = `${d}/${m}/${y}`;
        }
        
        let pdfUrl = document.getElementById('tripPdfUrl').value;
        let coverUrl = document.getElementById('tripCoverUrl').value;
        
        const tripPdf = document.getElementById('tripPdf').files[0];
        const tripCoverImage = document.getElementById('tripCoverImage').files[0];

        // Faz Uploads para o Firebase Storage se tiver arquivos
        if (tripPdf) pdfUrl = await uploadFileToStorage(tripPdf, 'pdfs');
        if (tripCoverImage) coverUrl = await uploadFileToStorage(tripCoverImage, 'covers');
        
        // Salva Documento no Firestore
        await addDoc(collection(db, "trips"), {
            name: tripName,
            year: tripYear,
            date: rawDate,
            description: document.getElementById('tripDescription').value,
            location: document.getElementById('tripLocation').value,
            people: document.getElementById('tripPeople').value,
            pdfUrl: pdfUrl || '',
            coverImage: coverUrl || '',
            createdAt: new Date().toISOString()
        });
        
        showNotification('Viagem adicionada com sucesso!');
        document.getElementById('addTripModal').classList.remove('active');
        document.getElementById('addTripForm').reset();
        loadTrips();

    } catch (error) { 
        console.error(error);
        showNotification('Erro ao adicionar viagem.', 'error'); 
    } finally {
        btnSalvar.innerHTML = '<i class="fas fa-save"></i> Salvar';
        btnSalvar.disabled = false;
    }
});

// Adicionar Fotos
document.getElementById('uploadPhotosBtn').addEventListener('click', async () => {
    const files = document.getElementById('photosInput').files;
    if (files.length === 0 || !currentTrip) { showNotification('Selecione fotos', 'error'); return; }
    
    const progress = document.getElementById('uploadProgress');
    const fill = document.getElementById('progressFill');
    const text = document.getElementById('progressText');
    const btn = document.getElementById('uploadPhotosBtn');
    
    progress.style.display = 'block';
    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Salvando...';
    btn.disabled = true;
    
    try {
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            // 1. Upload pro Firebase Storage
            const url = await uploadFileToStorage(file, `photos/${currentTrip.id}`);
            // 2. Salva link no Firestore
            await addDoc(collection(db, "photos"), {
                tripId: currentTrip.id,
                url: url,
                uploadedAt: new Date().toISOString()
            });
            
            const percent = ((i + 1) / files.length) * 100;
            fill.style.width = percent + '%';
            text.textContent = `${i + 1} / ${files.length}`;
        }
        
        showNotification('Fotos enviadas!');
        document.getElementById('addPhotosModal').classList.remove('active');
        document.getElementById('photosInput').value = '';
        progress.style.display = 'none'; fill.style.width = '0%';
        
        loadPhotos(currentTrip.id);
        loadTrips(); // atualiza counter sidebar
    } catch (error) {
        showNotification('Erro ao salvar foto.', 'error');
    } finally {
        btn.innerHTML = '<i class="fas fa-upload"></i> Upload';
        btn.disabled = false;
    }
});

const browsePhotosBtn = document.getElementById('browsePhotos');
if(browsePhotosBtn) browsePhotosBtn.addEventListener('click', () => document.getElementById('photosInput').click());

// Adicionar Item Checklist
const addItemForm = document.getElementById('addItemForm');
if (addItemForm) {
    addItemForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!currentTrip) return;
        
        try {
            await addDoc(collection(db, "checklist"), {
                tripId: currentTrip.id,
                name: document.getElementById('itemName').value,
                category: document.getElementById('itemCategory').value,
                checked: false,
                createdAt: new Date().toISOString()
            });
            
            showNotification('Item adicionado!');
            document.getElementById('addItemModal').classList.remove('active');
            document.getElementById('addItemForm').reset();
            
            const people = currentTrip.people ? currentTrip.people.split(',').map(p => p.trim()) : ['Pessoa 1', 'Pessoa 2'];
            loadChecklist(currentTrip.id, people);
        } catch(error) { showNotification('Erro ao adicionar item.', 'error'); }
    });
}

window.addEventListener('resize', () => { if (window.innerWidth > 768) sidebar.classList.remove('open'); });

// Inicializar carregamento principal
loadTrips();