// script.js - Lógica Principal OTIMIZADA
import { db, storage } from './firebase-config.js';
import { 
    collection, addDoc, getDocs, doc, deleteDoc, updateDoc, query, orderBy, where
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { 
    ref, uploadBytes, getDownloadURL
} from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';

// Estado global
let currentTrip = null;
let currentMap = null;
let pdfDoc = null;
let currentPage = 1;

// Elementos DOM
const sidebar = document.getElementById('sidebar');
const menuToggle = document.getElementById('menuToggle');
const closeSidebar = document.getElementById('closeSidebar');
const mainContent = document.getElementById('mainContent');
const yearsList = document.getElementById('yearsList');
const tripContainer = document.getElementById('tripContainer');
const themeToggle = document.getElementById('themeToggle');
const backToTop = document.getElementById('backToTop');
const searchInput = document.getElementById('searchTrips');

// Sistema de Notificações
function showNotification(message, type = 'success') {
    const container = document.getElementById('notificationContainer');
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    
    const icons = {
        success: 'fa-check-circle',
        error: 'fa-exclamation-circle',
        info: 'fa-info-circle'
    };
    
    notification.innerHTML = `
        <i class="fas ${icons[type]}"></i>
        <div>
            <strong>${type === 'success' ? 'Sucesso!' : type === 'error' ? 'Erro!' : 'Info'}</strong>
            <p>${message}</p>
        </div>
        <button onclick="this.parentElement.remove()">
            <i class="fas fa-times"></i>
        </button>
    `;
    
    container.appendChild(notification);
    setTimeout(() => notification.remove(), 4000);
}

// Toggle Sidebar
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

// Theme Toggle
themeToggle.addEventListener('click', () => {
    document.body.classList.toggle('light-mode');
    const isLight = document.body.classList.contains('light-mode');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    themeToggle.innerHTML = isLight ? '<i class="fas fa-sun"></i>' : '<i class="fas fa-moon"></i>';
});

// Carregar tema salvo
const savedTheme = localStorage.getItem('theme');
if (savedTheme === 'light') {
    document.body.classList.add('light-mode');
    themeToggle.innerHTML = '<i class="fas fa-sun"></i>';
}

// Back to Top
window.addEventListener('scroll', () => {
    if (window.scrollY > 300) {
        backToTop.classList.add('visible');
    } else {
        backToTop.classList.remove('visible');
    }
});

backToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Explore button
const exploreBtn = document.getElementById('exploreBtn');
if (exploreBtn) {
    exploreBtn.addEventListener('click', () => {
        tripContainer.scrollIntoView({ behavior: 'smooth' });
    });
}

// Carregar viagens do Firebase
async function loadTrips() {
    try {
        const tripsQuery = query(collection(db, 'trips'), orderBy('year', 'desc'));
        const querySnapshot = await getDocs(tripsQuery);
        
        const tripsByYear = {};
        let totalTrips = 0;
        
        querySnapshot.forEach((doc) => {
            const trip = { id: doc.id, ...doc.data() };
            const year = trip.year;
            
            if (!tripsByYear[year]) {
                tripsByYear[year] = [];
            }
            tripsByYear[year].push(trip);
            totalTrips++;
        });
        
        // Atualizar stats
        document.getElementById('totalTrips').textContent = totalTrips;
        
        displayTrips(tripsByYear);
        
        // Carregar total de fotos
        const photosSnapshot = await getDocs(collection(db, 'photos'));
        document.getElementById('totalPhotos').textContent = photosSnapshot.size;
        
    } catch (error) {
        console.error('Erro ao carregar viagens:', error);
        showNotification('Erro ao carregar viagens. Verifique Firebase.', 'error');
    }
}

// Exibir viagens na sidebar
function displayTrips(tripsByYear) {
    yearsList.innerHTML = '';
    
    const years = Object.keys(tripsByYear).sort((a, b) => b - a);
    
    years.forEach(year => {
        const yearDiv = document.createElement('div');
        yearDiv.className = 'year-group';
        
        const yearHeader = document.createElement('div');
        yearHeader.className = 'year-header';
        yearHeader.innerHTML = `
            <h3><i class="fas fa-calendar-alt"></i> ${year}</h3>
            <span class="trip-count">${tripsByYear[year].length}</span>
        `;
        
        const tripsList = document.createElement('div');
        tripsList.className = 'trips-list';
        
        tripsByYear[year].forEach(trip => {
            const tripItem = document.createElement('div');
            tripItem.className = 'trip-item';
            tripItem.innerHTML = `
                <h4><i class="fas fa-map-marker-alt"></i> ${trip.name}</h4>
                <p>${trip.date}</p>
            `;
            
            tripItem.addEventListener('click', () => {
                document.querySelectorAll('.trip-item').forEach(item => {
                    item.classList.remove('active');
                });
                tripItem.classList.add('active');
                displayTripDetails(trip);
            });
            
            tripsList.appendChild(tripItem);
        });
        
        yearHeader.addEventListener('click', () => {
            tripsList.classList.toggle('open');
        });
        
        if (year === years[0]) {
            tripsList.classList.add('open');
        }
        
        yearDiv.appendChild(yearHeader);
        yearDiv.appendChild(tripsList);
        yearsList.appendChild(yearDiv);
    });
}

// Buscar viagens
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

// Exibir detalhes da viagem
async function displayTripDetails(trip) {
    currentTrip = trip;
    
    const people = trip.people ? trip.people.split(',').map(p => p.trim()) : ['Pessoa 1', 'Pessoa 2'];
    
    tripContainer.innerHTML = `
        <div class="trip-header">
            <h1 class="trip-title">${trip.name}</h1>
            <div class="trip-meta">
                <span><i class="fas fa-calendar"></i> ${trip.date}</span>
                <span><i class="fas fa-map-marker-alt"></i> ${trip.location}</span>
                <span><i class="fas fa-users"></i> ${people.join(', ')}</span>
            </div>
        </div>
        
        ${trip.description ? `
            <div class="trip-description">
                <p>${trip.description}</p>
            </div>
        ` : ''}
        
        <div class="tabs">
            <button class="tab-btn active" data-tab="itinerary">
                <i class="fas fa-file-pdf"></i> Itinerário
            </button>
            <button class="tab-btn" data-tab="checklist">
                <i class="fas fa-list-check"></i> Checklist
            </button>
            <button class="tab-btn" data-tab="map">
                <i class="fas fa-map"></i> Mapa
            </button>
            <button class="tab-btn" data-tab="photos">
                <i class="fas fa-images"></i> Fotos
            </button>
        </div>
        
        <div class="tab-content active" id="itinerary-content">
            ${trip.pdfUrl ? `
                <div class="pdf-viewer">
                    <div class="pdf-controls">
                        <button id="prevPage"><i class="fas fa-chevron-left"></i></button>
                        <span>Página: <span id="pageNum">1</span> / <span id="pageCount">0</span></span>
                        <button id="nextPage"><i class="fas fa-chevron-right"></i></button>
                        <button id="zoomIn"><i class="fas fa-search-plus"></i></button>
                        <button id="zoomOut"><i class="fas fa-search-minus"></i></button>
                    </div>
                    <canvas id="pdfCanvas"></canvas>
                </div>
            ` : trip.coverImage ? `
                <div style="text-align: center;">
                    <img src="${trip.coverImage}" alt="${trip.name}" 
                         style="max-width: 100%; border-radius: 16px; box-shadow: var(--shadow-lg);">
                </div>
            ` : `
                <div class="welcome-message">
                    <i class="fas fa-file-pdf"></i>
                    <p>Nenhum itinerário adicionado</p>
                </div>
            `}
        </div>
        
        <div class="tab-content" id="checklist-content">
            <div class="checklist-container">
                <div class="checklist-header">
                    <h2><i class="fas fa-suitcase"></i> O que levar</h2>
                    <button class="submit-btn" id="addItemBtn" style="width: auto; padding: 10px 20px;">
                        <i class="fas fa-plus"></i> Adicionar
                    </button>
                </div>
                <div class="checklist-stats" id="checklistStats"></div>
                <div id="checklistSections"></div>
            </div>
        </div>
        
        <div class="tab-content" id="map-content">
            <div id="map"></div>
        </div>
        
        <div class="tab-content" id="photos-content">
            <button class="submit-btn" id="addPhotoBtn" style="width: auto; margin-bottom: 20px;">
                <i class="fas fa-plus"></i> Adicionar Fotos
            </button>
            <div class="gallery" id="gallery"></div>
        </div>
        
        <button class="submit-btn" id="deleteTripBtn" style="background: #ef4444; margin-top: 30px;">
            <i class="fas fa-trash"></i> Deletar Viagem
        </button>
    `;
    
    // Tab navigation
    const tabBtns = document.querySelectorAll('.tab-btn');
    const tabContents = document.querySelectorAll('.tab-content');
    
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.dataset.tab;
            
            tabBtns.forEach(b => b.classList.remove('active'));
            tabContents.forEach(c => c.classList.remove('active'));
            
            btn.classList.add('active');
            document.getElementById(`${tabName}-content`).classList.add('active');
            
            if (tabName === 'map' && !currentMap) {
                initMap(trip.location);
            } else if (tabName === 'checklist') {
                loadChecklist(trip.id, people);
            }
        });
    });
    
    if (trip.pdfUrl) {
        loadPDF(trip.pdfUrl);
    }
    
    loadPhotos(trip.id);
    
    // Event listeners
    const addPhotoBtn = document.getElementById('addPhotoBtn');
    if (addPhotoBtn) {
        addPhotoBtn.addEventListener('click', () => {
            document.getElementById('addPhotosModal').classList.add('active');
        });
    }
    
    const addItemBtn = document.getElementById('addItemBtn');
    if (addItemBtn) {
        addItemBtn.addEventListener('click', () => {
            const modal = document.getElementById('addItemModal');
            const categorySelect = document.getElementById('itemCategory');
            
            categorySelect.innerHTML = `
                <option value="comum">📦 Ambos</option>
                <option value="person1">👤 ${people[0]}</option>
                <option value="person2">👤 ${people[1]}</option>
            `;
            
            modal.classList.add('active');
        });
    }
    
    const deleteTripBtn = document.getElementById('deleteTripBtn');
    if (deleteTripBtn) {
        deleteTripBtn.addEventListener('click', async () => {
            if (confirm('Tem certeza que deseja deletar esta viagem?')) {
                try {
                    await deleteDoc(doc(db, 'trips', trip.id));
                    
                    // Deletar checklist items
                    const itemsQuery = query(collection(db, 'checklistItems'), where('tripId', '==', trip.id));
                    const itemsSnapshot = await getDocs(itemsQuery);
                    itemsSnapshot.forEach(async (itemDoc) => {
                        await deleteDoc(doc(db, 'checklistItems', itemDoc.id));
                    });
                    
                    // Deletar fotos
                    const photosQuery = query(collection(db, 'photos'), where('tripId', '==', trip.id));
                    const photosSnapshot = await getDocs(photosQuery);
                    photosSnapshot.forEach(async (photoDoc) => {
                        await deleteDoc(doc(db, 'photos', photoDoc.id));
                    });
                    
                    showNotification('Viagem deletada com sucesso!');
                    tripContainer.innerHTML = `
                        <div class="welcome-message">
                            <i class="fas fa-map-marked-alt"></i>
                            <h2>Bem-vindos!</h2>
                            <p>Selecione uma viagem na barra lateral ou crie uma nova</p>
                        </div>
                    `;
                    loadTrips();
                } catch (error) {
                    console.error('Erro ao deletar:', error);
                    showNotification('Erro ao deletar viagem', 'error');
                }
            }
        });
    }
}

// Inicializar mapa
async function initMap(location) {
    try {
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(location)}`);
        const data = await response.json();
        
        let lat = -15.7801, lon = -47.9292, zoom = 4;
        
        if (data && data.length > 0) {
            lat = parseFloat(data[0].lat);
            lon = parseFloat(data[0].lon);
            zoom = 13;
        }
        
        currentMap = L.map('map').setView([lat, lon], zoom);
        
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© OpenStreetMap'
        }).addTo(currentMap);
        
        L.marker([lat, lon]).addTo(currentMap)
            .bindPopup(`<b>${location}</b>`)
            .openPopup();
    } catch (error) {
        console.error('Erro ao carregar mapa:', error);
    }
}

// Carregar PDF
async function loadPDF(url) {
    const pdfjsLib = window['pdfjs-dist/build/pdf'];
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    
    try {
        pdfDoc = await pdfjsLib.getDocument(url).promise;
        document.getElementById('pageCount').textContent = pdfDoc.numPages;
        
        renderPage(currentPage);
        
        document.getElementById('prevPage').addEventListener('click', () => {
            if (currentPage <= 1) return;
            currentPage--;
            renderPage(currentPage);
        });
        
        document.getElementById('nextPage').addEventListener('click', () => {
            if (currentPage >= pdfDoc.numPages) return;
            currentPage++;
            renderPage(currentPage);
        });
        
        let scale = 1.5;
        document.getElementById('zoomIn').addEventListener('click', () => {
            scale += 0.25;
            renderPage(currentPage, scale);
        });
        
        document.getElementById('zoomOut').addEventListener('click', () => {
            if (scale <= 0.5) return;
            scale -= 0.25;
            renderPage(currentPage, scale);
        });
    } catch (error) {
        console.error('Erro ao carregar PDF:', error);
    }
}

async function renderPage(num, scale = 1.5) {
    const page = await pdfDoc.getPage(num);
    const viewport = page.getViewport({ scale });
    const canvas = document.getElementById('pdfCanvas');
    const context = canvas.getContext('2d');
    
    canvas.height = viewport.height;
    canvas.width = viewport.width;
    
    await page.render({ canvasContext: context, viewport: viewport }).promise;
    
    document.getElementById('pageNum').textContent = num;
    document.getElementById('prevPage').disabled = (num <= 1);
    document.getElementById('nextPage').disabled = (num >= pdfDoc.numPages);
}

// Carregar checklist
async function loadChecklist(tripId, people) {
    try {
        const itemsQuery = query(collection(db, 'checklistItems'), where('tripId', '==', tripId));
        const querySnapshot = await getDocs(itemsQuery);
        
        const items = { comum: [], person1: [], person2: [] };
        let total = 0, checked = 0;
        
        querySnapshot.forEach((doc) => {
            const item = { id: doc.id, ...doc.data() };
            if (items[item.category]) {
                items[item.category].push(item);
                total++;
                if (item.checked) checked++;
            }
        });
        
        const statsDiv = document.getElementById('checklistStats');
        const percentage = total > 0 ? Math.round((checked / total) * 100) : 0;
        
        statsDiv.innerHTML = `
            <span><i class="fas fa-tasks"></i> ${checked} / ${total} completos</span>
            <span><i class="fas fa-chart-pie"></i> ${percentage}%</span>
        `;
        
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
                <div class="section-header">
                    <div class="section-title">${section.title}</div>
                    <div>${sectionChecked} / ${sectionItems.length}</div>
                </div>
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
                        <button class="delete-item-btn" data-id="${item.id}">
                            <i class="fas fa-trash"></i>
                        </button>
                    `;
                    
                    const checkbox = itemDiv.querySelector('.item-checkbox');
                    checkbox.addEventListener('change', async (e) => {
                        try {
                            await updateDoc(doc(db, 'checklistItems', item.id), {
                                checked: e.target.checked
                            });
                            itemDiv.classList.toggle('checked', e.target.checked);
                            loadChecklist(tripId, people);
                        } catch (error) {
                            console.error('Erro ao atualizar:', error);
                            e.target.checked = !e.target.checked;
                        }
                    });
                    
                    const deleteBtn = itemDiv.querySelector('.delete-item-btn');
                    deleteBtn.addEventListener('click', async () => {
                        if (confirm('Deletar este item?')) {
                            try {
                                await deleteDoc(doc(db, 'checklistItems', item.id));
                                loadChecklist(tripId, people);
                            } catch (error) {
                                console.error('Erro ao deletar:', error);
                            }
                        }
                    });
                    
                    itemsContainer.appendChild(itemDiv);
                });
            }
        });
    } catch (error) {
        console.error('Erro ao carregar checklist:', error);
    }
}

// Carregar fotos
async function loadPhotos(tripId) {
    const gallery = document.getElementById('gallery');
    if (!gallery) return;
    
    try {
        const photosQuery = query(collection(db, 'photos'), orderBy('uploadedAt', 'desc'));
        const querySnapshot = await getDocs(photosQuery);
        
        gallery.innerHTML = '';
        let hasPhotos = false;
        
        querySnapshot.forEach((doc) => {
            const photo = doc.data();
            if (photo.tripId === tripId) {
                hasPhotos = true;
                const photoDiv = document.createElement('div');
                photoDiv.className = 'gallery-item';
                photoDiv.innerHTML = `<img src="${photo.url}" alt="Foto">`;
                photoDiv.addEventListener('click', () => window.open(photo.url, '_blank'));
                gallery.appendChild(photoDiv);
            }
        });
        
        if (!hasPhotos) {
            gallery.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 40px;">Nenhuma foto ainda</p>';
        }
    } catch (error) {
        console.error('Erro ao carregar fotos:', error);
    }
}

// Modal handlers
const modals = ['addTripModal', 'addPhotosModal', 'addItemModal'];

modals.forEach(modalId => {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    
    const closeBtn = modal.querySelector('.close-modal');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            modal.classList.remove('active');
        });
    }
    
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.classList.remove('active');
        }
    });
});

// Adicionar viagem
document.getElementById('addTripBtn').addEventListener('click', () => {
    document.getElementById('addTripModal').classList.add('active');
});

document.getElementById('addTripForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const tripName = document.getElementById('tripName').value;
    const tripYear = parseInt(document.getElementById('tripYear').value);
    const tripDate = document.getElementById('tripDate').value;
    const tripDescription = document.getElementById('tripDescription').value;
    const tripLocation = document.getElementById('tripLocation').value;
    const tripPeople = document.getElementById('tripPeople').value;
    const tripPdf = document.getElementById('tripPdf').files[0];
    const tripPdfUrl = document.getElementById('tripPdfUrl').value;
    const tripCoverImage = document.getElementById('tripCoverImage').files[0];
    const tripCoverUrl = document.getElementById('tripCoverUrl').value;
    
    try {
        let pdfUrl = tripPdfUrl;
        let coverImage = tripCoverUrl;
        
        if (tripPdf) {
            const pdfRef = ref(storage, `pdfs/${Date.now()}_${tripPdf.name}`);
            await uploadBytes(pdfRef, tripPdf);
            pdfUrl = await getDownloadURL(pdfRef);
        }
        
        if (tripCoverImage) {
            const imageRef = ref(storage, `covers/${Date.now()}_${tripCoverImage.name}`);
            await uploadBytes(imageRef, tripCoverImage);
            coverImage = await getDownloadURL(imageRef);
        }
        
        await addDoc(collection(db, 'trips'), {
            name: tripName,
            year: tripYear,
            date: tripDate,
            description: tripDescription,
            location: tripLocation,
            people: tripPeople,
            pdfUrl: pdfUrl || '',
            coverImage: coverImage || '',
            createdAt: new Date().toISOString()
        });
        
        showNotification('Viagem adicionada com sucesso!');
        document.getElementById('addTripModal').classList.remove('active');
        document.getElementById('addTripForm').reset();
        loadTrips();
    } catch (error) {
        console.error('Erro:', error);
        showNotification('Erro ao adicionar viagem', 'error');
    }
});

// Upload de fotos
document.getElementById('uploadPhotosBtn').addEventListener('click', async () => {
    const files = document.getElementById('photosInput').files;
    if (files.length === 0 || !currentTrip) {
        showNotification('Selecione fotos e uma viagem', 'error');
        return;
    }
    
    const progress = document.getElementById('uploadProgress');
    const fill = document.getElementById('progressFill');
    const text = document.getElementById('progressText');
    
    progress.style.display = 'block';
    
    try {
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const imageRef = ref(storage, `photos/${currentTrip.id}/${Date.now()}_${file.name}`);
            
            await uploadBytes(imageRef, file);
            const url = await getDownloadURL(imageRef);
            
            await addDoc(collection(db, 'photos'), {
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
        progress.style.display = 'none';
        fill.style.width = '0%';
        loadPhotos(currentTrip.id);
    } catch (error) {
        console.error('Erro:', error);
        showNotification('Erro ao enviar fotos', 'error');
    }
});

// Adicionar item checklist
document.getElementById('addItemForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    if (!currentTrip) {
        showNotification('Selecione uma viagem', 'error');
        return;
    }
    
    const itemName = document.getElementById('itemName').value;
    const itemCategory = document.getElementById('itemCategory').value;
    
    try {
        await addDoc(collection(db, 'checklistItems'), {
            tripId: currentTrip.id,
            name: itemName,
            category: itemCategory,
            checked: false,
            createdAt: new Date().toISOString()
        });
        
        showNotification('Item adicionado!');
        document.getElementById('addItemModal').classList.remove('active');
        document.getElementById('addItemForm').reset();
        
        const people = currentTrip.people ? currentTrip.people.split(',').map(p => p.trim()) : ['Pessoa 1', 'Pessoa 2'];
        loadChecklist(currentTrip.id, people);
    } catch (error) {
        console.error('Erro:', error);
        showNotification('Erro ao adicionar item', 'error');
    }
});

// Responsive
window.addEventListener('resize', () => {
    if (window.innerWidth > 768) {
        sidebar.classList.remove('open');
    }
});

// Inicializar
loadTrips();