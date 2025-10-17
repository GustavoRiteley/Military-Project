const UNIT_TYPES = {
    INFANTRY: { name: 'Infantry', icon: 'fa-user-group', color: '#0095b6' },
    ARMOR: { name: 'Armor', icon: 'fa-shield', color: '#ff6b6b' },
    ARTILLERY: { name: 'Artillery', icon: 'fa-burst', color: '#ffa500' },
    DRONE: { name: 'Drone', icon: 'fa-helicopter', color: '#9b59b6' },
    RECON: { name: 'Reconnaissance', icon: 'fa-binoculars', color: '#3498db' },
    SUPPORT: { name: 'Support', icon: 'fa-truck-medical', color: '#2ecc71' }
};

const UNIT_STATUS = {
    ACTIVE: { name: 'Active', color: '#2ecc71', icon: 'fa-circle-check' },
    MOVING: { name: 'Moving', color: '#3498db', icon: 'fa-route' },
    COMBAT: { name: 'In Combat', color: '#e74c3c', icon: 'fa-burst' },
    WOUNDED: { name: 'Wounded', color: '#f39c12', icon: 'fa-heart-crack' },
    KIA: { name: 'KIA', color: '#95a5a6', icon: 'fa-skull-crossbones' },
    STANDBY: { name: 'Standby', color: '#95a5a6', icon: 'fa-pause' }
};

class AresC2 {
    constructor() {
        this.map = null;
        this.platoons = [];
        this.activePlatoon = null;
        this.movingSquad = null;
        this.filters = {
            types: Object.keys(UNIT_TYPES),
            statuses: Object.keys(UNIT_STATUS)
        };
        this.logEntries = document.getElementById('log-entries');
        this.platoonList = document.getElementById('platoon-list');
        this.contextMenu = document.getElementById('context-menu');
        this.filterModal = document.getElementById('filter-modal');
        this.initMap();
        this.addEventListeners();
        this.updateStats();
        this.log("Ares C2 System started.", "info");
    }

    initMap() {
        ymaps.ready(() => {
            this.map = new ymaps.Map("map", {
                center: [55.76, 37.64],
                zoom: 10,
                controls: ["zoomControl", "typeSelector", "fullscreenControl"]
            });

            this.map.events.add('click', this.handleMapClick.bind(this));
            this.log("Yandex Map initialized.", "success");
        });
    }

    addEventListeners() {
        document.getElementById('add-platoon-btn').addEventListener('click', () => this.addPlatoon());
        document.getElementById('clear-log-btn').addEventListener('click', () => this.clearLog());
        document.getElementById('filter-btn').addEventListener('click', () => this.showFilterModal());
        document.getElementById('export-btn').addEventListener('click', () => this.exportData());
        document.getElementById('import-btn').addEventListener('click', () => this.importData());
        document.getElementById('clear-all-btn').addEventListener('click', () => this.clearAll());
        
        this.filterModal.querySelector('.close-modal').addEventListener('click', () => {
            this.filterModal.classList.add('hidden');
        });
        
        document.getElementById('apply-filters-btn').addEventListener('click', () => this.applyFilters());
        document.getElementById('reset-filters-btn').addEventListener('click', () => this.resetFilters());
        
        this.filterModal.addEventListener('click', (e) => {
            if (e.target === this.filterModal) {
                this.filterModal.classList.add('hidden');
            }
        });
        
        document.addEventListener('click', (e) => {
            if (!this.contextMenu.contains(e.target)) {
                this.contextMenu.classList.add('hidden');
            }
        });
    }

    handleMapClick(e) {
        if (this.movingSquad) {
            const coords = e.get('coords');
            this.movingSquad.moveTo(coords);
            this.log(`Squad ${this.movingSquad.id} moved to [${coords.map(c => c.toFixed(4)).join(', ')}].`, "success");
            this.movingSquad = null;
            document.body.style.cursor = 'default';
            return;
        }

        if (this.activePlatoon) {
            const coords = e.get('coords');
            const selectedType = document.getElementById('unit-type-select').value;
            this.activePlatoon.addSquad(coords, selectedType);
            this.log(`${UNIT_TYPES[selectedType].name} Squad added to Platoon ${this.activePlatoon.id}.`, "success");
            this.updateStats();
        } else {
            this.log("Select a platoon before adding a squad.", "warning");
        }
    }

    addPlatoon() {
        const newPlatoon = new Platoon(this.platoons.length + 1, this);
        this.platoons.push(newPlatoon);
        this.renderPlatoons();
        this.activePlatoon = newPlatoon;
        this.log(`Platoon ${newPlatoon.id} created and activated.`, "info");
        this.updateStats();
    }

    removePlatoon(platoonId) {
        if (!window.confirm(`Are you sure you want to remove Platoon ${platoonId} and all its squads?`)) {
            return;
        }
        this.platoons = this.platoons.filter(platoon => {
            if (platoon.id === platoonId) {
                platoon.squads.forEach(squad => squad.removeFromMap(this.map));
                return false;
            }
            return true;
        });
        if (this.activePlatoon && this.activePlatoon.id === platoonId) {
            this.activePlatoon = null;
        }
        this.renderPlatoons();
        this.updateStats();
        this.log(`Platoon ${platoonId} and its squads removed.`, "warning");
    }

    renderPlatoons() {
        this.platoonList.innerHTML = '';
        this.platoons.forEach(platoon => {
            const platoonDiv = document.createElement('div');
            platoonDiv.className = 'platoon-item';
            
            const activeIndicator = this.activePlatoon === platoon ? ' 🎯' : '';
            
            platoonDiv.innerHTML = `
                <h4>Platoon ${platoon.id}${activeIndicator} <span style="font-size: 0.8em; color: #888;">(${platoon.squads.length} units)</span>
                    <button class="remove-platoon-btn" data-platoon-id="${platoon.id}" title="Remove Platoon"><i class="fa-solid fa-times"></i></button>
                </h4>
                <ul class="squad-list" id="platoon-${platoon.id}-squads">
                </ul>
            `;
            this.platoonList.appendChild(platoonDiv);
            platoon.renderSquads();

            platoonDiv.addEventListener('click', (e) => {
                if (e.target.closest('.squad-actions') || e.target.closest('.remove-platoon-btn')) return;
                this.activePlatoon = platoon;
                this.renderPlatoons();
                this.log(`Platoon ${platoon.id} selected.`, "info");
            });

            platoonDiv.querySelector(".remove-platoon-btn").addEventListener("click", (e) => {
                e.stopPropagation();
                this.removePlatoon(platoon.id);
            });
        });
    }

    updateStats() {
        const totalPlatoons = this.platoons.length;
        const totalSquads = this.platoons.reduce((sum, p) => sum + p.squads.length, 0);
        const activeSquads = this.platoons.reduce((sum, p) => 
            sum + p.squads.filter(s => s.status === 'ACTIVE').length, 0);
        
        document.getElementById('total-platoons').textContent = totalPlatoons;
        document.getElementById('total-squads').textContent = totalSquads;
        document.getElementById('active-squads').textContent = activeSquads;
    }

    log(message, type = "info") {
        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;
        entry.textContent = `[${new Date().toLocaleTimeString()}] ${message}`;
        this.logEntries.prepend(entry);
        if (this.logEntries.children.length > 100) {
            this.logEntries.removeChild(this.logEntries.lastChild);
        }
    }

    clearLog() {
        this.logEntries.innerHTML = '';
        this.log("Battle log cleared.", "info");
    }

    showContextMenu(x, y, squad) {
        this.contextMenu.style.left = `${x}px`;
        this.contextMenu.style.top = `${y}px`;
        this.contextMenu.classList.remove('hidden');

        const unitType = UNIT_TYPES[squad.type];
        this.contextMenu.querySelector('.context-menu-header').innerHTML = 
            `<i class="fa-solid ${unitType.icon}"></i> Squad ${squad.id} - ${unitType.name}`;

        const newMenu = this.contextMenu.cloneNode(true);
        this.contextMenu.parentNode.replaceChild(newMenu, this.contextMenu);
        this.contextMenu = newMenu;

        this.contextMenu.querySelectorAll('li').forEach(item => {
            item.onclick = () => {
                const action = item.dataset.action;
                this.performSquadAction(action, squad);
                this.contextMenu.classList.add('hidden');
            };
        });
    }

    performSquadAction(action, squad) {
        switch (action) {
            case 'move':
                this.movingSquad = squad;
                document.body.style.cursor = 'crosshair';
                this.log(`Click on the map to move Squad ${squad.id}.`, "info");
                break;
            case 'status':
                this.cycleSquadStatus(squad);
                break;
            case 'delete':
                squad.platoon.removeSquad(squad);
                this.log(`Squad ${squad.id} removed.`, "warning");
                this.updateStats();
                break;
        }
    }

    cycleSquadStatus(squad) {
        const statuses = Object.keys(UNIT_STATUS);
        const currentIndex = statuses.indexOf(squad.status);
        const nextIndex = (currentIndex + 1) % statuses.length;
        const newStatus = statuses[nextIndex];
        
        squad.changeStatus(newStatus);
        this.log(`Squad ${squad.id} status changed to ${UNIT_STATUS[newStatus].name}.`, "info");
        this.renderPlatoons();
        this.updateStats();
    }

    showFilterModal() {
        this.filterModal.classList.remove('hidden');
    }

    applyFilters() {
        const typeCheckboxes = document.querySelectorAll('.filter-type:checked');
        const statusCheckboxes = document.querySelectorAll('.filter-status:checked');
        
        this.filters.types = Array.from(typeCheckboxes).map(cb => cb.value);
        this.filters.statuses = Array.from(statusCheckboxes).map(cb => cb.value);
        
        this.applyVisibilityFilters();
        this.filterModal.classList.add('hidden');
        this.log(`Filters applied: ${this.filters.types.length} types, ${this.filters.statuses.length} statuses.`, "info");
    }

    resetFilters() {
        document.querySelectorAll('.filter-type, .filter-status').forEach(cb => cb.checked = true);
        this.filters.types = Object.keys(UNIT_TYPES);
        this.filters.statuses = Object.keys(UNIT_STATUS);
        this.applyVisibilityFilters();
        this.log("Filters reset.", "info");
    }

    applyVisibilityFilters() {
        this.platoons.forEach(platoon => {
            platoon.squads.forEach(squad => {
                const visible = this.filters.types.includes(squad.type) && 
                               this.filters.statuses.includes(squad.status);
                squad.setVisibility(visible);
            });
        });
    }

    exportData() {
        const data = {
            version: '1.0',
            timestamp: new Date().toISOString(),
            platoons: this.platoons.map(p => ({
                id: p.id,
                squads: p.squads.map(s => ({
                    id: s.id,
                    type: s.type,
                    status: s.status,
                    coords: s.coords
                }))
            }))
        };
        
        const dataStr = JSON.stringify(data, null, 2);
        const blob = new Blob([dataStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ares-c2-export-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(url);
        
        this.log("Data exported successfully.", "success");
    }

    importData() {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json';
        input.onchange = (e) => {
            const file = e.target.files[0];
            const reader = new FileReader();
            reader.onload = (event) => {
                try {
                    const data = JSON.parse(event.target.result);
                    this.loadData(data);
                    this.log("Data imported successfully.", "success");
                } catch (error) {
                    this.log("Error importing data: " + error.message, "error");
                }
            };
            reader.readAsText(file);
        };
        input.click();
    }

    loadData(data) {
        this.clearAll(false);
        
        data.platoons.forEach(pData => {
            const platoon = new Platoon(pData.id, this);
            this.platoons.push(platoon);
            
            pData.squads.forEach(sData => {
                const squad = new Squad(sData.id, sData.coords, platoon, sData.type);
                squad.status = sData.status;
                platoon.squads.push(squad);
                squad.addToMap(this.map);
            });
        });
        
        this.renderPlatoons();
        this.updateStats();
        if (this.platoons.length > 0) {
            this.activePlatoon = this.platoons[0];
        }
    }

    clearAll(confirm = true) {
        if (confirm && !window.confirm('Are you sure you want to clear all data?')) {
            return;
        }
        
        this.platoons.forEach(platoon => {
            platoon.squads.forEach(squad => {
                squad.removeFromMap(this.map);
            });
        });
        
        this.platoons = [];
        this.activePlatoon = null;
        this.renderPlatoons();
        this.updateStats();
        
        if (confirm) {
            this.log("All data cleared.", "warning");
        }
    }
}

class Platoon {
    constructor(id, aresC2) {
        this.id = id;
        this.aresC2 = aresC2;
        this.squads = [];
        this.squadListElement = null;
    }

    addSquad(coords, type = 'INFANTRY') {
        const newSquad = new Squad(this.squads.length + 1, coords, this, type);
        this.squads.push(newSquad);
        this.renderSquads();
        newSquad.addToMap(this.aresC2.map);
    }

    removeSquad(squadToRemove) {
        this.squads = this.squads.filter(squad => squad.id !== squadToRemove.id);
        squadToRemove.removeFromMap(this.aresC2.map);
        this.renderSquads();
        this.aresC2.renderPlatoons();
    }

    renderSquads() {
        if (!this.squadListElement) {
            this.squadListElement = document.getElementById(`platoon-${this.id}-squads`);
        }
        if (this.squadListElement) {
            this.squadListElement.innerHTML = '';
            this.squads.forEach(squad => {
                const squadLi = document.createElement('li');
                const unitType = UNIT_TYPES[squad.type];
                const unitStatus = UNIT_STATUS[squad.status];
                
                squadLi.innerHTML = `
                    <span class="squad-info">
                        <i class="fa-solid ${unitType.icon}" style="color: ${unitType.color};"></i>
                        <span style="font-weight: bold;">Squad ${squad.id}</span>
                        <i class="fa-solid ${unitStatus.icon}" style="color: ${unitStatus.color}; font-size: 0.8em;" title="${unitStatus.name}"></i>
                    </span>
                    <span class="squad-actions">
                        <button data-action="view-details" title="View details"><i class="fa-solid fa-eye"></i></button>
                        <button data-action="remove-squad" title="Remove"><i class="fa-solid fa-trash"></i></button>
                    </span>
                `;
                this.squadListElement.appendChild(squadLi);

                squadLi.querySelector('[data-action="remove-squad"]').addEventListener('click', (event) => {
                    event.stopPropagation();
                    this.removeSquad(squad);
                });

                squadLi.querySelector('[data-action="view-details"]').addEventListener('click', (event) => {
                    event.stopPropagation();
                    this.showSquadDetails(squad);
                });

                squadLi.addEventListener('contextmenu', (e) => {
                    e.preventDefault();
                    this.aresC2.showContextMenu(e.clientX, e.clientY, squad);
                });
            });
        }
    }

    showSquadDetails(squad) {
        const unitType = UNIT_TYPES[squad.type];
        const unitStatus = UNIT_STATUS[squad.status];
        
        this.aresC2.log(`
═══════════════════════════════════
📋 UNIT DETAILS
═══════════════════════════════════
ID: Squad ${squad.id}
Platoon: ${this.id}
Type: ${unitType.name}
Status: ${unitStatus.name}
Coordinates: [${squad.coords[0].toFixed(4)}, ${squad.coords[1].toFixed(4)}]
═══════════════════════════════════
        `.trim(), "info");
        
        if (squad.marker) {
            const balloonContent = `
                <b>Squad ${squad.id}</b><br>
                Platoon: ${this.id}<br>
                Type: ${unitType.name}<br>
                Status: ${unitStatus.name}<br>
                Coordinates: [${squad.coords[0].toFixed(4)}, ${squad.coords[1].toFixed(4)}]
            `;
            squad.marker.properties.set('balloonContent', balloonContent);
            squad.marker.balloon.open();
        }
    }
}

class Squad {
    constructor(id, coords, platoon, type = 'INFANTRY') {
        this.id = id;
        this.coords = coords;
        this.platoon = platoon;
        this.type = type;
        this.status = 'ACTIVE';
        this.marker = null;
        this.createMarker();
    }

    createMarker() {
        const unitType = UNIT_TYPES[this.type];
        const unitStatus = UNIT_STATUS[this.status];

        const iconContent = `<i class="fa-solid ${unitType.icon}" style="color: ${unitType.color};"></i>`;
        const statusContent = `<i class="fa-solid ${unitStatus.icon}" style="color: ${unitStatus.color}; font-size: 0.8em;" title="${unitStatus.name}"></i>`;

        this.marker = new ymaps.Placemark(this.coords, {
            balloonContent: `
                <b>Squad ${this.id}</b><br>
                Platoon: ${this.platoon.id}<br>
                Type: ${unitType.name}<br>
                Status: ${unitStatus.name}<br>
                Coordinates: [${this.coords[0].toFixed(4)}, ${this.coords[1].toFixed(4)}]
            `,
            iconContent: `<div class="unit-marker">${iconContent}</div>`
        }, {
            iconLayout: 'default#imageWithContent',
            iconImageHref: '', 
            iconImageSize: [30, 30],
            iconImageOffset: [-15, -15],
            iconContentOffset: [0, 0]
        });

        this.marker.events.add('contextmenu', (e) => {
            e.preventDefault();
            this.platoon.aresC2.showContextMenu(e.clientX, e.clientY, this);
        });
    }

    addToMap(map) {
        map.geoObjects.add(this.marker);
    }

    removeFromMap(map) {
        map.geoObjects.remove(this.marker);
    }

    moveTo(newCoords) {
        this.coords = newCoords;
        this.marker.geometry.setCoordinates(newCoords);
        this.changeStatus('MOVING');
        setTimeout(() => this.changeStatus('ACTIVE'), 3000); 
        this.platoon.aresC2.renderPlatoons();
    }

    changeStatus(newStatus) {
        this.status = newStatus;
        const unitStatus = UNIT_STATUS[this.status];
        const statusIcon = `<i class="fa-solid ${unitStatus.icon}" style="color: ${unitStatus.color}; font-size: 0.8em;" title="${unitStatus.name}"></i>`;
        
        const currentIconContent = this.marker.properties.get('iconContent');
        const updatedIconContent = currentIconContent.replace(/<i class=\"fa-solid fa-[^>]+><\/i>/, statusIcon);
        this.marker.properties.set('iconContent', updatedIconContent);

        this.platoon.aresC2.updateStats();
        this.platoon.aresC2.renderPlatoons();
    }

    setVisibility(visible) {
        if (visible) {
            this.marker.options.set('visible', true);
        } else {
            this.marker.options.set('visible', false);
        }
    }
}

const aresC2 = new AresC2();

