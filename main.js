const STORAGE_KEY = "km-e-horas-data";
const speedInput = document.getElementById("speed");
const technicianForm = document.getElementById("technician-form");
const storeForm = document.getElementById("store-form");
const technicianList = document.getElementById("technician-list");
const storeList = document.getElementById("store-list");
const resultsBox = document.getElementById("results");
const technicianCount = document.getElementById("technician-count");
const storeCount = document.getElementById("store-count");
const technicianEditIdInput = document.getElementById("technician-edit-id");
const storeEditIdInput = document.getElementById("store-edit-id");
const storeNumberInput = document.getElementById("store-number");
const technicianCancelEditButton = document.getElementById("technician-cancel-edit");
const storeCancelEditButton = document.getElementById("store-cancel-edit");
const technicianBatchButton = document.getElementById("technician-batch-btn");
const storeBatchButton = document.getElementById("store-batch-btn");
const technicianBatchInput = document.getElementById("technician-batch-input");
const storeBatchInput = document.getElementById("store-batch-input");
const technicianAddressInput = document.getElementById("technician-address");
const storeAddressInput = document.getElementById("store-address");
const technicianMappingPanel = document.getElementById("technician-mapping");
const storeMappingPanel = document.getElementById("store-mapping");
const technicianMapName = document.getElementById("technician-map-name");
const technicianMapLocality = document.getElementById("technician-map-locality");
const technicianMapAddress = document.getElementById("technician-map-address");
const technicianMapPhone = document.getElementById("technician-map-phone");
const technicianMappingConfirm = document.getElementById("technician-mapping-confirm");
const technicianMappingCancel = document.getElementById("technician-mapping-cancel");
const storeMapName = document.getElementById("store-map-name");
const storeMapLocality = document.getElementById("store-map-locality");
const storeMapAddress = document.getElementById("store-map-address");
const storeMapPhone = document.getElementById("store-map-phone");
const storeMapNumber = document.getElementById("store-map-number");
const storeMappingConfirm = document.getElementById("store-mapping-confirm");
const storeMappingCancel = document.getElementById("store-mapping-cancel");

let pendingBatchRaw = { technician: null, store: null };

let technicians = [];
let stores = [];

function createItemId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function normalizeText(value) {
    return String(value || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

function normalizeItems(items, prefix) {
    return items.map((item, index) => ({
        ...item,
        id: item.id || createItemId(`${prefix}-${index + 1}`)
    }));
}

function loadState() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;

    try {
        const parsed = JSON.parse(saved);
        technicians = normalizeItems(parsed.technicians || [], "tech");
        stores = normalizeItems(parsed.stores || [], "store");
    } catch (error) {
        console.error("Não foi possível carregar os dados salvos.", error);
    }
}

async function ensureCoordinates(item) {
    if (!item) return false;
    if (typeof item.lat === 'number' && typeof item.lng === 'number' && !isNaN(item.lat) && !isNaN(item.lng)) return true;

    try {
        const res = await tryGeocodeWithHeuristics({ name: item.name, locality: item.locality, address: item.address, rawCols: item.rawCols });
        if (res && typeof res.lat === 'number') {
            item.lat = res.lat;
            item.lng = res.lng;
            if (res.display) item.locality = res.display;
            return true;
        }
    } catch (err) {
        // can't geocode
    }
    return false;
}

async function computeAllPairDistances() {
    const failed = [];
    // ensure coords for all technicians
    for (const t of technicians) {
        const ok = await ensureCoordinates(t);
        if (!ok) failed.push({ type: 'technician', name: t.name, locality: t.locality });
    }
    // ensure coords for all stores
    for (const s of stores) {
        const ok = await ensureCoordinates(s);
        if (!ok) failed.push({ type: 'store', name: s.name, locality: s.locality });
    }

    // reset distances
    technicians.forEach(t => t.distances = []);
    stores.forEach(s => s.distances = []);

    for (const t of technicians) {
        for (const s of stores) {
            if (typeof t.lat !== 'number' || typeof t.lng !== 'number' || typeof s.lat !== 'number' || typeof s.lng !== 'number') {
                // skip if coordinates missing
                continue;
            }
            try {
                const km = calculateDistanceKm(t, s);
                if (!t.distances) t.distances = [];
                if (!s.distances) s.distances = [];
                t.distances.push({ storeId: s.id, km });
                s.distances.push({ techId: t.id, km });
            } catch (err) {
                continue;
            }
        }
    }

    if (failed.length) {
        // report unsuccessful geocoding attempts
        console.warn('Não foi possível geocodificar:', failed);
    }
}

function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ technicians, stores }));
}

function resetForm(type) {
    const form = type === "technician" ? technicianForm : storeForm;
    form.reset();
    if (type === "technician") {
        technicianEditIdInput.value = "";
        technicianAddressInput.value = "";
        technicianCancelEditButton.classList.add("hidden");
        form.querySelector("button[type='submit']").textContent = "Adicionar técnico";
    } else {
        storeEditIdInput.value = "";
        storeAddressInput.value = "";
        storeNumberInput.value = "";
        storeCancelEditButton.classList.add("hidden");
        form.querySelector("button[type='submit']").textContent = "Adicionar loja";
    }
}

function startEditing(type, id) {
    const items = type === "technician" ? technicians : stores;
    const item = items.find((entry) => entry.id === id);
    if (!item) return;

    const form = type === "technician" ? technicianForm : storeForm;
    const textInputs = form.querySelectorAll("input[type='text']");
    textInputs[0].value = item.name;
    textInputs[1].value = item.locality;

    if (type === "technician") {
        technicianEditIdInput.value = item.id;
        technicianAddressInput.value = item.address || "";
        technicianCancelEditButton.classList.remove("hidden");
        form.querySelector("button[type='submit']").textContent = "Salvar técnico";
    } else {
        storeEditIdInput.value = item.id;
        storeAddressInput.value = item.address || "";
        storeNumberInput.value = item.number || "";
        storeCancelEditButton.classList.remove("hidden");
        form.querySelector("button[type='submit']").textContent = "Salvar loja";
    }
}

function renderLists() {
    technicianCount.textContent = technicians.length;
    storeCount.textContent = stores.length;

    technicianList.innerHTML = "";
    if (technicians.length === 0) {
        technicianList.innerHTML = '<li class="empty-state">Nenhum técnico cadastrado ainda.</li>';
    } else {
        technicians.forEach((item) => {
            const li = document.createElement("li");
            li.innerHTML = `
                <div class="item-text">
                    <strong>${escapeHtml(item.name)}</strong>
                    <span>${escapeHtml(item.locality)}</span>
                    ${item.address ? `<div class="item-phone">Endereço: ${escapeHtml(item.address)}</div>` : ""}
                    ${item.phone ? `<div class="item-phone">Tel: ${escapeHtml(item.phone)}</div>` : ""}
                </div>
                <div class="item-actions">
                    <a class="action-link" href="https://www.openstreetmap.org/search?query=${encodeURIComponent(item.locality)}" target="_blank" rel="noopener">Mapa</a>
                    <button type="button" class="action-btn edit" data-type="technician" data-id="${item.id}">Editar</button>
                    <button type="button" class="action-btn delete" data-type="technician" data-id="${item.id}">Excluir</button>
                </div>
            `;
            technicianList.appendChild(li);
        });
    }

    storeList.innerHTML = "";
    if (stores.length === 0) {
        storeList.innerHTML = '<li class="empty-state">Nenhuma loja cadastrada ainda.</li>';
    } else {
        stores.forEach((item) => {
            const li = document.createElement("li");
            li.innerHTML = `
                <div class="item-text">
                    <strong>${escapeHtml(item.name)}</strong>
                    <span>${escapeHtml(item.locality)}</span>
                    ${item.address ? `<div class="item-phone">Endereço: ${escapeHtml(item.address)}</div>` : ""}
                    ${item.number ? `<div class="item-phone">Número: ${escapeHtml(item.number)}</div>` : ""}
                    ${item.phone ? `<div class="item-phone">Tel: ${escapeHtml(item.phone)}</div>` : ""}
                </div>
                <div class="item-actions">
                    <a class="action-link" href="https://www.openstreetmap.org/search?query=${encodeURIComponent(item.locality)}" target="_blank" rel="noopener">Mapa</a>
                    <button type="button" class="action-btn edit" data-type="store" data-id="${item.id}">Editar</button>
                    <button type="button" class="action-btn delete" data-type="store" data-id="${item.id}">Excluir</button>
                </div>
            `;
            storeList.appendChild(li);
        });
    }

    renderResults();
}

function toRadians(value) {
    return (value * Math.PI) / 180;
}

function calculateDistanceKm(from, to) {
    const earthRadiusKm = 6371;
    const dLat = toRadians(to.lat - from.lat);
    const dLng = toRadians(to.lng - from.lng);

    const lat1 = toRadians(from.lat);
    const lat2 = toRadians(to.lat);

    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.sin(dLng / 2) * Math.sin(dLng / 2) * Math.cos(lat1) * Math.cos(lat2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return earthRadiusKm * c;
}

function formatHours(distanceKm) {
    const speed = Number(speedInput.value) || 40;
    const hours = distanceKm / speed;
    if (hours < 1) {
        const minutes = Math.round(hours * 60);
        return `${minutes} min`;
    }
    const hoursInt = Math.floor(hours);
    const minutes = Math.round((hours - hoursInt) * 60);
    return `${hoursInt}h ${minutes}min`;
}

function renderResults() {
    if (technicians.length === 0 || stores.length === 0) {
        resultsBox.innerHTML = '<div class="empty-state">Cadastre pelo menos um técnico e uma loja para ver os cálculos.</div>';
        return;
    }

    const rows = technicians.flatMap((technician) =>
        stores.map((store) => {
            // try to use precomputed distances when available
            let distanceKm = null;
            if (technician.distances && Array.isArray(technician.distances)) {
                const rec = technician.distances.find(d => d.storeId === store.id);
                if (rec) distanceKm = rec.km;
            }
            if (distanceKm == null && store.distances && Array.isArray(store.distances)) {
                const rec2 = store.distances.find(d => d.techId === technician.id);
                if (rec2) distanceKm = rec2.km;
            }
            if (distanceKm == null) distanceKm = calculateDistanceKm(technician, store);
            const routeUrl = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(`${technician.lat},${technician.lng};${store.lat},${store.lng}`)}`;
            return `
                <div class="result-row">
                    <div><strong>${escapeHtml(technician.name)}</strong><span>${escapeHtml(technician.locality)}</span></div>
                    <div><strong>${escapeHtml(store.name)}</strong><span>${escapeHtml(store.locality)}</span></div>
                    <div>${distanceKm.toFixed(1)} km</div>
                    <div>${formatHours(distanceKm)}</div>
                    <div><a class="action-link" href="${routeUrl}" target="_blank" rel="noopener">Mapa</a></div>
                </div>
            `;
        })
    );

    resultsBox.innerHTML = rows.join("");
}

function parseBatchEntries(rawText) {
    return rawText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => {
            // If line contains tab-separated columns (pasted from Excel), split by tab first
            if (line.indexOf('\t') !== -1) {
                const cols = line.split('\t').map((c) => c.trim()).filter(Boolean);
                // heurística: first column = name, try to find city/state and phone
                const name = cols[0] || '';
                let city = '';
                let state = '';
                let phone = '';

                // try to locate state as short uppercase token (e.g., SP, GO)
                for (let i = 1; i < cols.length; i++) {
                    const token = cols[i];
                    if (/^[A-Z]{2,3}$/.test(token)) {
                        state = token;
                        // previous column might be city
                        city = cols[i - 1] || '';
                        // phone might be next column
                        phone = cols[i + 1] || '';
                        break;
                    }
                }

                // fallback: if no state found, try common headers: cidade, endereco, etc. Use second column as locality
                if (!city && cols.length >= 2) {
                    city = cols[1];
                }

                const locality = state ? `${city}, ${state}` : city || cols.slice(1).join(' ');
                return {
                    name: name,
                        locality: locality.trim(),
                        phone: phone ? String(phone).trim() : undefined,
                        rawCols: cols
                };
            }

            // If no tabs, accept 'Name | Locality' or 'Name,Locality' or 'Name - Locality'
            const pipeMatch = line.match(/^(.+?)\s*(?:\||,|- )\s*(.+)$/);
            if (pipeMatch) {
                return { name: pipeMatch[1].trim(), locality: pipeMatch[2].trim(), rawCols: [pipeMatch[1].trim(), pipeMatch[2].trim()] };
            }

            // If single column, try to split by multiple spaces separating name and city
            const spaceMatch = line.match(/^(.+?)\s{2,}(.+)$/);
            if (spaceMatch) {
                return { name: spaceMatch[1].trim(), locality: spaceMatch[2].trim(), rawCols: [spaceMatch[1].trim(), spaceMatch[2].trim()] };
            }

            // If nothing matched, skip
            return null;
        })
        .filter(Boolean);
}

async function addBatchItems(type, rawText) {
    const parsedEntries = parseBatchEntries(rawText);
    if (!parsedEntries.length) {
        throw new Error("Nenhum item válido foi encontrado. Use o formato Nome | Localidade, um por linha.");
    }

    const items = type === "technician" ? technicians : stores;
    const existingKeys = new Set(items.map((item) => `${normalizeText(item.name)}|${normalizeText(item.locality)}`));
    const newItems = [];
    const failedImports = [];

    for (const entry of parsedEntries) {
        if (!entry.name || !entry.locality) {
            continue;
        }

        const key = `${normalizeText(entry.name)}|${normalizeText(entry.locality)}`;
        if (existingKeys.has(key)) {
            continue;
        }

        try {
            const coordinates = await tryGeocodeWithHeuristics(entry);
            const newItem = {
                id: createItemId(type === "technician" ? "tech" : "store"),
                name: entry.name,
                locality: coordinates && coordinates.display ? coordinates.display : entry.locality,
                lat: coordinates.lat,
                lng: coordinates.lng
            };
            if (entry.phone) newItem.phone = entry.phone;
            newItems.push(newItem);
            existingKeys.add(key);
        } catch (err) {
            failedImports.push({ name: entry.name, locality: entry.locality, reason: err.message });
            continue;
        }
    }

    if (!newItems.length) {
        const msg = failedImports.length
            ? `Nenhum registro novo adicionado. Erros: ${failedImports.map(f => `${f.name} (${f.locality})`).join('; ')}`
            : 'Todos os registros da lista já estavam cadastrados.';
        throw new Error(msg);
    }

    if (type === "technician") {
        technicians = [...technicians, ...newItems];
    } else {
        stores = [...stores, ...newItems];
    }

    // recompute pair distances so the new store/technician has entries for all counterparts
    await computeAllPairDistances();
    saveState();
    renderLists();

    if (failedImports.length) {
        alert(`Alguns registros não foram localizados:\n${failedImports.map(f => `${f.name} — ${f.locality}`).join('\n')}`);
    }
}

function detectColumnsFromText(rawText) {
    const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) return [];
    const first = lines[0];
    let cols = [];
    if (first.indexOf('\t') !== -1) {
        cols = first.split('\t').map((c, i) => c || `Coluna ${i+1}`);
    } else if (first.indexOf('|') !== -1) {
        cols = first.split('|').map((c, i) => c.trim() || `Coluna ${i+1}`);
    } else if (first.indexOf(',') !== -1) {
        cols = first.split(',').map((c, i) => c.trim() || `Coluna ${i+1}`);
    } else {
        // try to split by multiple spaces
        const parts = first.split(/\s{2,}/).map((c,i) => c.trim() || `Coluna ${i+1}`);
        if (parts.length > 1) cols = parts;
    }
    // if still empty, return single column
    if (!cols.length) return [first];
    // normalize column names
    return cols.map((c, i) => c || `Coluna ${i+1}`);
}

function populateMappingSelects(selectEl, columns) {
    selectEl.innerHTML = '';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = 'Ignorar';
    selectEl.appendChild(noneOpt);
    columns.forEach((col, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = col;
        selectEl.appendChild(opt);
    });
}

function showMappingPanel(type, rawText) {
    const columns = detectColumnsFromText(rawText);
    pendingBatchRaw[type] = rawText;
    if (type === 'technician') {
        populateMappingSelects(technicianMapName, columns);
        populateMappingSelects(technicianMapLocality, columns);
        populateMappingSelects(technicianMapAddress, columns);
        populateMappingSelects(technicianMapPhone, columns);
        technicianMappingPanel.classList.remove('hidden');
        technicianBatchButton.disabled = true;
    } else {
        populateMappingSelects(storeMapName, columns);
        populateMappingSelects(storeMapLocality, columns);
        populateMappingSelects(storeMapAddress, columns);
        populateMappingSelects(storeMapPhone, columns);
        populateMappingSelects(storeMapNumber, columns);
        storeMappingPanel.classList.remove('hidden');
        storeBatchButton.disabled = true;
    }
}

function hideMappingPanel(type) {
    pendingBatchRaw[type] = null;
    if (type === 'technician') {
        technicianMappingPanel.classList.add('hidden');
        technicianBatchButton.disabled = false;
    } else {
        storeMappingPanel.classList.add('hidden');
        storeBatchButton.disabled = false;
    }
}

function parseMappedEntriesFromRaw(type, mapping) {
    const rawText = pendingBatchRaw[type];
    if (!rawText) return [];
    const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const entries = [];
    for (const line of lines) {
        let cols = [];
        if (line.indexOf('\t') !== -1) cols = line.split('\t').map(c => c.trim());
        else if (line.indexOf('|') !== -1) cols = line.split('|').map(c => c.trim());
        else if (line.indexOf(',') !== -1) cols = line.split(',').map(c => c.trim());
        else cols = line.split(/\s{2,}/).map(c => c.trim());

        const name = mapping.name !== '' ? (cols[Number(mapping.name)] || '') : '';
        const locality = mapping.locality !== '' ? (cols[Number(mapping.locality)] || '') : '';
        const address = mapping.address !== '' ? (cols[Number(mapping.address)] || '') : undefined;
        const phone = mapping.phone !== '' ? (cols[Number(mapping.phone)] || '') : undefined;
        const number = mapping.number !== '' ? (cols[Number(mapping.number)] || '') : undefined;
        const entry = { name, locality, address, phone, rawCols: cols };
        if (number) entry.number = number;
        if (name && locality) entries.push(entry);
    }
    return entries;
}

async function processMappedEntries(type, mappedEntries) {
    if (!mappedEntries.length) {
        throw new Error('Nenhum registro válido após mapeamento.');
    }
    const items = type === 'technician' ? technicians : stores;
    const existingKeys = new Set(items.map((item) => `${normalizeText(item.name)}|${normalizeText(item.locality)}`));
    const newItems = [];
    const failedMapped = [];
    for (const entry of mappedEntries) {
        const key = `${normalizeText(entry.name)}|${normalizeText(entry.locality)}`;
        if (existingKeys.has(key)) continue;
        try {
            const coordinates = await tryGeocodeWithHeuristics(entry);
            const newItem = {
                id: createItemId(type === 'technician' ? 'tech' : 'store'),
                name: entry.name,
                locality: coordinates && coordinates.display ? coordinates.display : entry.locality,
                address: entry.address || undefined,
                lat: coordinates.lat,
                lng: coordinates.lng
            };
            if (entry.phone) newItem.phone = entry.phone;
            if (entry.address) newItem.address = entry.address;
            if (type === 'store' && entry.number) newItem.number = entry.number;
            newItems.push(newItem);
            existingKeys.add(key);
        } catch (err) {
            failedMapped.push({ name: entry.name, locality: entry.locality, reason: err.message });
            continue;
        }
    }
    if (!newItems.length) {
        const msg = failedMapped.length
            ? `Nenhum registro novo adicionado. Erros: ${failedMapped.map(f => `${f.name} (${f.locality})`).join('; ')}`
            : 'Todos os registros já estavam cadastrados.';
        throw new Error(msg);
    }
    if (type === 'technician') technicians = [...technicians, ...newItems];
    else stores = [...stores, ...newItems];
    await computeAllPairDistances();
    saveState();
    renderLists();
    if (failedMapped.length) {
        alert(`Alguns registros não foram localizados:\n${failedMapped.map(f => `${f.name} — ${f.locality}`).join('\n')}`);
    }
}

async function geocodeLocality(locality) {
    // Try multiple variants to improve chances of finding the place
    const attempts = [locality.trim(), `${locality.trim()}, Brasil`, `${locality.trim()} BR`];

    for (const attempt of attempts) {
        try {
            const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(attempt)}`;
            const response = await fetch(url, {
                headers: {
                    "Accept-Language": "pt-BR"
                }
            });

            if (!response.ok) {
                // Try next attempt
                continue;
            }

            const data = await response.json();
            if (data && data.length) {
                return {
                    lat: Number(data[0].lat),
                    lng: Number(data[0].lon),
                    locality: attempt
                };
            }
        } catch (err) {
            // ignore and try next
            continue;
        }
    }

    throw new Error("Localidade não encontrada");
}

async function tryGeocodeWithHeuristics(entry) {
    // entry: { name, locality, address?, phone?, rawCols? }
    const tried = new Set();
    const candidates = [];
    if (entry.address && entry.locality) candidates.push(`${entry.address}, ${entry.locality}`);
    if (entry.address) candidates.push(entry.address);
    if (entry.locality) candidates.push(entry.locality);
    if (entry.name && entry.address && entry.locality) candidates.push(`${entry.name}, ${entry.address}, ${entry.locality}`);
    if (entry.name && entry.locality) candidates.push(`${entry.name}, ${entry.locality}`);
    // include rawCols joined forms
    if (entry.rawCols && Array.isArray(entry.rawCols)) {
        const cols = entry.rawCols.filter(Boolean);
        if (cols.length) {
            candidates.push(cols.join(', '));
            candidates.push(cols.join(' '));
            // try combinations of last two columns as city/state
            if (cols.length >= 2) candidates.push(`${cols[cols.length-2]}, ${cols[cols.length-1]}`);
            // try first as name and rest as address
            if (cols.length >= 2) candidates.push(`${cols[0]}, ${cols.slice(1).join(' ')}`);
        }
    }

    // also try adding Brasil suffix
    const withBrasil = [];
    for (const c of candidates) {
        withBrasil.push(c + ', Brasil');
        withBrasil.push(c + ' BR');
    }
    candidates.push(...withBrasil);

    for (const cand of candidates) {
        if (!cand) continue;
        const key = cand.toLowerCase();
        if (tried.has(key)) continue;
        tried.add(key);
        try {
            const result = await geocodeLocality(cand);
            // augment return with display string
            return { lat: result.lat, lng: result.lng, display: cand };
        } catch (err) {
            // continue trying
            continue;
        }
    }

    // last resort: try the original locality with Brasil appended in geocodeLocality itself already
    throw new Error('Localidade não encontrada');
}

async function handleAddItem(event, type) {
    event.preventDefault();
    const form = event.currentTarget;
    const textInputs = form.querySelectorAll("input[type='text']");
    const nameInput = textInputs[0];
    const localityInput = textInputs[1];
    const name = nameInput.value.trim();
    const locality = localityInput.value.trim();

    if (!name || !locality) {
        alert("Preencha nome e localidade.");
        return;
    }

    const submitButton = form.querySelector("button[type='submit']");
    submitButton.disabled = true;
    submitButton.textContent = "Buscando localização...";

    const address = type === "technician" ? technicianAddressInput.value.trim() : storeAddressInput.value.trim();
    const number = type === "store" ? storeNumberInput.value.trim() : undefined;
    try {
        const coordinates = await tryGeocodeWithHeuristics({ name, locality, address });
        const item = { name, locality, address: address || undefined, lat: coordinates.lat, lng: coordinates.lng };
        if (type === "store") item.number = number;
        const items = type === "technician" ? technicians : stores;
        const editId = type === "technician" ? technicianEditIdInput.value : storeEditIdInput.value;

        if (editId) {
            const index = items.findIndex((entry) => entry.id === editId);
            if (index !== -1) {
                items[index] = { ...items[index], ...item, id: editId };
            }
        } else {
            items.push({ ...item, id: createItemId(type === "technician" ? "tech" : "store") });
        }
        // after add/edit, recompute pair distances and persist
        await computeAllPairDistances();
        saveState();
        renderLists();
        resetForm(type);
    } catch (error) {
        alert(error.message || "Não foi possível cadastrar este item.");
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = type === "technician" ? "Adicionar técnico" : "Adicionar loja";
    }
}

async function handleListAction(event) {
    const button = event.target.closest("button[data-id]");
    if (!button) return;

    const { type, id } = button.dataset;
    if (button.classList.contains("delete")) {
        const itemLabel = type === "technician" ? "técnico" : "loja";
        const items = type === "technician" ? technicians : stores;
        const shouldDelete = confirm(`Deseja excluir este ${itemLabel}?`);
        if (!shouldDelete) return;

        const filteredItems = items.filter((entry) => entry.id !== id);
        if (type === "technician") {
            technicians = filteredItems;
        } else {
            stores = filteredItems;
        }

        await computeAllPairDistances();
        saveState();
        renderLists();
        if (type === "technician") {
            resetForm("technician");
        } else {
            resetForm("store");
        }
        return;
    }

    if (button.classList.contains("edit")) {
        startEditing(type, id);
    }
}

technicianForm.addEventListener("submit", (event) => handleAddItem(event, "technician"));
storeForm.addEventListener("submit", (event) => handleAddItem(event, "store"));
technicianList.addEventListener("click", handleListAction);
storeList.addEventListener("click", handleListAction);
technicianCancelEditButton.addEventListener("click", () => resetForm("technician"));
storeCancelEditButton.addEventListener("click", () => resetForm("store"));

technicianBatchButton.addEventListener("click", async () => {
    const raw = technicianBatchInput.value;
    if (!raw.trim()) return;
    // if likely tab-separated or multiple columns, show mapping UI
    const cols = detectColumnsFromText(raw);
    if (cols.length > 1) {
        showMappingPanel('technician', raw);
        return;
    }
    technicianBatchButton.disabled = true;
    technicianBatchButton.textContent = "Adicionando...";

    try {
        await addBatchItems("technician", raw);
        technicianBatchInput.value = "";
    } catch (error) {
        alert(error.message || "Não foi possível adicionar os técnicos.");
    } finally {
        technicianBatchButton.disabled = false;
        technicianBatchButton.textContent = "Adicionar lista";
    }
});

storeBatchButton.addEventListener("click", async () => {
    const raw = storeBatchInput.value;
    if (!raw.trim()) return;
    const cols = detectColumnsFromText(raw);
    if (cols.length > 1) {
        showMappingPanel('store', raw);
        return;
    }
    storeBatchButton.disabled = true;
    storeBatchButton.textContent = "Adicionando...";

    try {
        await addBatchItems("store", raw);
        storeBatchInput.value = "";
    } catch (error) {
        alert(error.message || "Não foi possível adicionar as lojas.");
    } finally {
        storeBatchButton.disabled = false;
        storeBatchButton.textContent = "Adicionar lista";
    }
});

// Mapping confirm/cancel handlers
technicianMappingConfirm.addEventListener('click', async () => {
    const mapping = {
        name: technicianMapName.value,
        locality: technicianMapLocality.value,
        address: technicianMapAddress.value,
        phone: technicianMapPhone.value
    };
    technicianMappingConfirm.disabled = true;
    technicianMappingConfirm.textContent = 'Importando...';
    try {
        const mapped = parseMappedEntriesFromRaw('technician', mapping);
        await processMappedEntries('technician', mapped);
        technicianBatchInput.value = '';
        hideMappingPanel('technician');
    } catch (err) {
        alert(err.message || 'Erro ao importar.');
    } finally {
        technicianMappingConfirm.disabled = false;
        technicianMappingConfirm.textContent = 'Confirmar importação';
    }
});

technicianMappingCancel.addEventListener('click', () => {
    hideMappingPanel('technician');
});

storeMappingConfirm.addEventListener('click', async () => {
    const mapping = {
        name: storeMapName.value,
        locality: storeMapLocality.value,
        address: storeMapAddress.value,
        phone: storeMapPhone.value,
        number: storeMapNumber.value
    };
    storeMappingConfirm.disabled = true;
    storeMappingConfirm.textContent = 'Importando...';
    try {
        const mapped = parseMappedEntriesFromRaw('store', mapping);
        await processMappedEntries('store', mapped);
        storeBatchInput.value = '';
        hideMappingPanel('store');
    } catch (err) {
        alert(err.message || 'Erro ao importar.');
    } finally {
        storeMappingConfirm.disabled = false;
        storeMappingConfirm.textContent = 'Confirmar importação';
    }
});

storeMappingCancel.addEventListener('click', () => {
    hideMappingPanel('store');
});

speedInput.addEventListener("input", renderResults);

async function initApp() {
    loadState();
    if (technicians.length || stores.length) {
        await computeAllPairDistances();
    }
    renderLists();
}

initApp();