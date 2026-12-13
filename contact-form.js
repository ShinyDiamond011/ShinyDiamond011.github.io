const EMAILJS_CONFIG = {
    publicKey:  'idl4qE0qo_kDPSOSH',
    serviceId:  'service_81io6fs',
    templateId: 'template_u2rjxtf',
};

const MAP_CONFIG = {
    lat:   14.104402,
    lng:   122.947862,
    zoom:  16,
    label: 'Purok 1, Brgy. Camambugan, Daet',
};

const OPENCAGE_API_KEY = '28f20208ae9a41cd971bb2f93a8f0c46';


/* ============================================================
   EMAILJS INITIALIZATION
   ============================================================ */
function initEmailJS() {
    if (typeof emailjs === 'undefined') {
        console.warn('[EmailJS] SDK not loaded. Make sure the EmailJS script tag is in index.html.');
        return;
    }
    emailjs.init(EMAILJS_CONFIG.publicKey);
    console.log('%c[EmailJS] ✓ Initialized', 'color: #3ee6a0; font-weight: bold;');
}


/* ============================================================
   FORM VALIDATION
   ============================================================ */
function validateContactForm(data) {
    const errors = {};

    if (!data.from_name || data.from_name.trim().length < 2) {
        errors.name = 'Please enter your full name (at least 2 characters).';
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!data.from_email || !emailRegex.test(data.from_email.trim())) {
        errors.email = 'Please enter a valid email address.';
    }

    if (!data.subject || data.subject.trim().length < 3) {
        errors.subject = 'Please enter a subject (at least 3 characters).';
    }

    if (!data.message || data.message.trim().length < 20) {
        errors.message = 'Your message is too short. Please write at least 20 characters.';
    }

    return {
        valid: Object.keys(errors).length === 0,
        errors,
    };
}


/* ── Inline error display helpers ─── */
function showFieldError(fieldId, message) {
    const field = document.getElementById(fieldId);
    const errorEl = document.getElementById(`${fieldId}-error`);
    if (field) field.classList.add('field-error');
    if (errorEl) {
        errorEl.textContent = message;
        errorEl.style.display = 'block';
    }
}

function clearFieldErrors() {
    document.querySelectorAll('.cf-input, .cf-textarea').forEach(el => {
        el.classList.remove('field-error');
    });
    document.querySelectorAll('.cf-field-error').forEach(el => {
        el.textContent = '';
        el.style.display = 'none';
    });
}

function setFormState(state) {
    const btn        = document.getElementById('cf-submit-btn');
    const btnText    = document.getElementById('cf-btn-text');
    const btnSpinner = document.getElementById('cf-btn-spinner');
    const successMsg = document.getElementById('cf-success');
    const errorMsg   = document.getElementById('cf-error');

    if (!btn) return;

    successMsg && (successMsg.style.display = 'none');
    errorMsg   && (errorMsg.style.display   = 'none');
    btn.disabled = false;
    if (btnSpinner) btnSpinner.style.display = 'none';
    if (btnText)    btnText.textContent = 'Send request';

    if (state === 'loading') {
        btn.disabled = true;
        if (btnSpinner) btnSpinner.style.display = 'inline-block';
        if (btnText)    btnText.textContent = 'Sending request…';
    }
    if (state === 'success') {
        successMsg && (successMsg.style.display = 'flex');
    }
    if (state === 'error') {
        errorMsg && (errorMsg.style.display = 'flex');
    }
}


/* ============================================================
   FORM SUBMIT HANDLER
   ============================================================ */
async function handleContactSubmit(e) {
    e.preventDefault();
    clearFieldErrors();

    const form = e.target;
    const data = {
        from_name:  form.querySelector('#cf-name').value,
        from_email: form.querySelector('#cf-email').value,
        subject:    form.querySelector('#cf-subject').value,
        message:    form.querySelector('#cf-message').value,
        to_name:    'Dion Gabriel',
    };

    const { valid, errors } = validateContactForm(data);
    if (!valid) {
        if (errors.name)    showFieldError('cf-name',    errors.name);
        if (errors.email)   showFieldError('cf-email',   errors.email);
        if (errors.subject) showFieldError('cf-subject', errors.subject);
        if (errors.message) showFieldError('cf-message', errors.message);
        siteLog('warn', `POST /api/v1/messages → 422 validation failed (${Object.keys(errors).join(', ')})`);
        return;
    }

    setFormState('loading');
    siteLog('info', 'POST /api/v1/messages → dispatching via EmailJS…');
    const t0 = performance.now();

    try {
        await emailjs.send(
            EMAILJS_CONFIG.serviceId,
            EMAILJS_CONFIG.templateId,
            data
        );
        setFormState('success');
        form.reset();
        siteLog('ok', `POST /api/v1/messages → 201 Created (${Math.round(performance.now() - t0)}ms)`);
        console.log('%c[EmailJS] ✓ Message sent successfully', 'color: #3ee6a0; font-weight: bold;');
    } catch (err) {
        setFormState('error');
        siteLog('err', 'POST /api/v1/messages → 500 send failed');
        console.error('[EmailJS] Send failed:', err);
    }
}

/* Write to the site's build log (see script.js) */
function siteLog(level, msg) {
    if (window.SiteBuild) window.SiteBuild.log('contact', level, msg);
}


/* ============================================================
   LEAFLET MAP INITIALIZATION
   API #3 — OpenCage Geocoding API + Leaflet + OpenStreetMap
   ============================================================ */
async function initMap() {
    const mapContainer = document.getElementById('contact-map');
    if (!mapContainer) return;

    if (typeof L === 'undefined') {
        console.warn('[Leaflet] Library not loaded.');
        mapContainer.innerHTML = `
            <div class="map-fallback">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/>
                    <circle cx="12" cy="10" r="3"/>
                </svg>
                <span>Camarines Norte, Philippines</span>
            </div>`;
        return;
    }

    // ── API #3: OpenCage Geocoding API call ───────────────
    let city     = 'Daet';
    let province = 'Camarines Norte';
    let country  = 'Philippines';

    const geoStart = performance.now();
    try {
        const response = await fetch(
            `https://api.opencagedata.com/geocode/v1/json?q=${MAP_CONFIG.lat}+${MAP_CONFIG.lng}&key=${OPENCAGE_API_KEY}&language=en&pretty=1`
        );
        const data = await response.json();

        if (data.results && data.results.length > 0) {
            const components = data.results[0].components;
            city     = components.city || components.town || components.municipality || 'Daet';
            province = components.state || components.province || 'Camarines Norte';
            country  = components.country || 'Philippines';
            console.log('%c[OpenCage] ✓ Location resolved:', 'color: #3ee6a0; font-weight: bold;', data.results[0].formatted);
            siteLog('info', `GET opencage /geocode → ${response.status} · ${city}, ${province} (${Math.round(performance.now() - geoStart)}ms)`);
        }
    } catch (err) {
        siteLog('warn', 'GET opencage /geocode → failed, using fallback labels');
        console.warn('[OpenCage] Could not fetch location data. Using fallback labels.', err);
    }

    // ── Update card header with resolved data ─────────────
    const mapCardP = document.querySelector('.map-card-header p');
    if (mapCardP) {
        mapCardP.innerHTML = `${MAP_CONFIG.label}<br>${city}, ${province}, ${country}`;
    }

    // ── Render Leaflet map ────────────────────────────────
    const map = window._leafletMap = L.map('contact-map', {
        center:          [MAP_CONFIG.lat, MAP_CONFIG.lng],
        zoom:            MAP_CONFIG.zoom,
        scrollWheelZoom: false,
        zoomControl:     true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
    }).addTo(map);

    // Force tile refresh after map renders
    setTimeout(() => map.invalidateSize(), 300);

    const customIcon = L.divIcon({
        className: 'custom-map-marker',
        html: `
            <div class="map-pin">
                <svg viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
                </svg>
            </div>`,
        iconSize:    [40, 40],
        iconAnchor:  [20, 40],
        popupAnchor: [0, -44],
    });

    L.marker([MAP_CONFIG.lat, MAP_CONFIG.lng], { icon: customIcon })
        .addTo(map)
        .bindPopup(`
            <div class="map-popup">
                <strong>Dion Gabriel L. Tabanao</strong>
                <span>${MAP_CONFIG.label}</span>
                <span>${city}, ${province}</span>
                <span>${country}</span>
            </div>`, {
            maxWidth: 200,
            className: 'custom-popup',
        })
        .openPopup();

    siteLog('ok', `leaflet map mounted @ ${MAP_CONFIG.lat}, ${MAP_CONFIG.lng}`);
    console.log('%c[Leaflet] ✓ Map initialized', 'color: #3ee6a0; font-weight: bold;');
}


/* ============================================================
   MAIN INIT
   ============================================================ */
function initContactFeatures() {
    initEmailJS();

    const form = document.getElementById('contact-form');
    if (form) {
        form.addEventListener('submit', handleContactSubmit);
    }

    // ── Initialize map when it scrolls into view ──────────
    const mapContainer = document.getElementById('contact-map');
    if (mapContainer) {
        let mapInitialized = false;
        const mapObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting && !mapInitialized) {
                    mapInitialized = true;
                    mapObserver.disconnect();
                    initMap().then(() => {
                        // Extra invalidateSize after a short delay
                        // to guarantee tiles render correctly
                        setTimeout(() => {
                            if (window._leafletMap) {
                                window._leafletMap.invalidateSize();
                            }
                        }, 400);
                    });
                }
            });
        }, { threshold: 0.1 });
        mapObserver.observe(mapContainer);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initContactFeatures);
} else {
    initContactFeatures();
}