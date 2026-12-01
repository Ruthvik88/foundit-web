// ═══════════════════════════════════════════════════════════════
//  CampusClaim — Frontend Application
//  Connects to Express backend via fetch() API calls
// ═══════════════════════════════════════════════════════════════

const API_BASE = 'https://foundit-web.onrender.com';

// ── State ────────────────────────────────────────────────────
let items = [];
let activeTab = 'lost';
let activeCategory = 'all';
let searchQuery = '';
let activeLocation = '';
let activeStatus = 'active';
let currentOffset = 0;
const PAGE_SIZE = 12;
let hasMore = false;
let isLoadingMore = false;
let selectedImageFile = null;
let activeDialogItemId = null;
let dialogItem = null;
let activeVerifyItem = null;
let activityRequest = 0;
let currentUser = null;
let debounceTimer = null;
let listRequest = null;
let retryAppend = false;
let pendingAuthAction = null;

// ── DOM Elements ─────────────────────────────────────────────
const mainView = document.getElementById('main-view');
const verificationView = document.getElementById('verify-view');
const successView = document.getElementById('success-view');
const profileView = document.getElementById('profile-view');
const activityView = document.getElementById('inbox-view'); // Reusing activity variable for inbox
const reviewClaimsView = document.getElementById('claims-view');
const impactView = document.getElementById('impact-view');

const itemsGrid = document.getElementById('itemsGrid');
const emptyState = document.getElementById('emptyState');
const loadingState = document.getElementById('loadingState');
const tabBtns = document.querySelectorAll('.tab-btn');
const tabIndicator = document.querySelector('.tab-indicator');
// NOTE: category buttons are scoped to #categoryFilter so the status-filter
// buttons (which share the .cat-btn class) don't trigger category filtering.
const catBtns = document.querySelectorAll('#categoryFilter .cat-btn[data-cat]');
const searchInput = document.getElementById('searchInput');

const fabBtn = document.getElementById('fabBtn');
const formPanel = document.getElementById('formPanel');
const closePanelBtn = document.getElementById('closePanelBtn');
const reportForm = document.getElementById('reportForm');
const itemImageInput = document.getElementById('itemImage');
const imagePreview = document.getElementById('imagePreview');
const imagePreviewImg = document.getElementById('imagePreviewImg');
const removeImageBtn = document.getElementById('removeImageBtn');

const itemDialog = document.getElementById('itemDialog');
const dialogContent = document.getElementById('dialogContent');
const closeDialogBtn = document.getElementById('closeDialogBtn');

const statActive = document.getElementById('stat-active');
const statReturned = document.getElementById('stat-returned');

// Verification View
const verifyBackBtn = document.getElementById('verifyBackBtn');
const verifyItemMedia = document.getElementById('verifyItemMedia');
const verifyItemType = document.getElementById('verifyItemType');
const verifyItemName = document.getElementById('verifyItemName');
const verifyItemDesc = document.getElementById('verifyItemDesc');
const verifyItemCategory = document.getElementById('verifyItemCategory');
const verifyItemDate = document.getElementById('verifyItemDate');
const verifyItemLocation = document.getElementById('verifyItemLocation');

const verifyQuestionLabel = document.getElementById('verifyQuestionLabel');
const verifyQuestionText = document.getElementById('verifyQuestionText');
const verifyAnswerInput = document.getElementById('verifyAnswerInput');
const verifyErrorMsg = document.getElementById('verifyErrorMsg');
const submitVerifyBtn = document.getElementById('submitVerifyBtn');
const verifySummaryIcon = document.querySelector('.summary-icon');
const verifyBadge = document.querySelector('.verify-badge');
const cancelVerifyBtn = document.querySelector('.verify-actions .cancel-btn');

// Success View
const successContactValue = document.getElementById('successContactValue');
const emailContactBtn = document.getElementById('emailContactBtn');
const successDoneBtn = document.getElementById('successDoneBtn');

// Auth elements
const authArea = document.getElementById('authArea');
const signInBtn = document.getElementById('signInBtn');
const authModal = document.getElementById('authModal');
const campusDialog = document.getElementById('campusDialog');
const campusForm = document.getElementById('campusForm');
const campusStatus = document.getElementById('campusStatus');
const campusError = document.getElementById('campusError');
const reportError = document.getElementById('reportError');
const closeAuthBtn = document.getElementById('closeAuthBtn');
const authTabBtns = document.querySelectorAll('.auth-tab-btn');
const authTabIndicator = document.querySelector('.auth-tab-indicator');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const loginError = document.getElementById('loginError');
const registerError = document.getElementById('registerError');
const profileName = document.getElementById('profileName');
const profileEmail = document.getElementById('profileEmail');
const profileAvatar = document.getElementById('profileAvatar');

// ── Icons & Helpers ──────────────────────────────────────────
const categoryIcons = {
    'electronics': '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2" ry="2"></rect><rect x="9" y="9" width="6" height="6"></rect></svg>',
    'clothing': '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.38 3.46L16 2a8.5 8.5 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"></path></svg>',
    'accessories': '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>',
    'keys': '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"></path></svg>',
    'other': '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>'
};

const clockIcon = `<svg class="meta-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`;
const pinIcon = `<svg class="meta-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;

function escapeHtml(value = '') {
    return String(value).replace(/[&<>"']/g, (character) => {
        const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
        return entities[character];
    });
}

function formatItemDate(date, options = { month: 'short', day: 'numeric' }) {
    const value = new Date((date || '').slice(0, 10) + 'T00:00:00Z');
    return Number.isFinite(value.getTime())
        ? value.toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
        : 'Date unavailable';
}

function getDialogAction(item) {
    if (item.type === 'lost') {
        return {
            label: 'I found this item',
            note: "Answer the reporter’s question to get their contact details."
        };
    }
    return {
        label: 'This item is mine',
        note: "Answer the reporter’s question to get their contact details."
    };
}

/**
 * Map API response fields to the frontend's expected property names.
 */
function mapItem(apiItem) {
    return {
        id: apiItem.id,
        type: apiItem.type,
        name: apiItem.title,
        category: apiItem.category,
        date: apiItem.date_reported,
        location: apiItem.location,
        description: apiItem.description || '',
        reportedBy: apiItem.reported_by,
        expiresAt: apiItem.expires_at,
        icon: apiItem.emoji,
        image: apiItem.image_url,
        question: apiItem.verification_question,
        status: apiItem.status,
        variance: Math.floor(Math.random() * 3) + 1,
    };
}

// ── Toast Notification ───────────────────────────────────────
function showToast(message, duration = 3000) {
    let toast = document.querySelector('.toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.className = 'toast';
        toast.setAttribute('role', 'status');
        document.body.appendChild(toast);
    }
    toast.textContent = message;
    
    // Clear any existing timeout on this toast
    if (toast.hideTimeout) clearTimeout(toast.hideTimeout);
    
    // Force reflow
    void toast.offsetWidth;
    toast.classList.add('visible');
    
    toast.hideTimeout = setTimeout(() => toast.classList.remove('visible'), duration);
}

// ── Auth Helpers ─────────────────────────────────────────────
function getToken() {
    return sessionStorage.getItem('cc_token');
}

function setToken(token) {
    sessionStorage.setItem('cc_token', token);
}

function clearToken() {
    sessionStorage.removeItem('cc_token');
}

function authHeaders() {
    const token = getToken();
    return token ? { 'Authorization': `Bearer ${token}` } : {};
}

function updateAuthUI() {
    if (currentUser) {
        authArea.innerHTML = `
            <div class="auth-session">
                <button class="auth-profile-trigger" id="profileTriggerBtn" type="button" aria-label="Open profile">
                    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"
                        fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                        stroke-linejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                    <span class="auth-user-name">${escapeHtml(currentUser.name)}</span>
                </button>
                <button class="auth-signout" id="signOutBtn" type="button">Sign out</button>
            </div>
        `;
        document.getElementById('profileTriggerBtn').addEventListener('click', () => showView('profile'));
        document.getElementById('signOutBtn').addEventListener('click', signOut);
        renderProfile();
    } else {
        authArea.innerHTML = `
            <button class="auth-btn" id="signInBtn">
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"
                    fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                    stroke-linejoin="round">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                </svg>
                Sign in
            </button>
        `;
        document.getElementById('signInBtn').addEventListener('click', openAuthModal);
    }
    loadClaimActivity();
}

function renderProfile() {
    if (!currentUser) return;

    if (profileName) profileName.textContent = currentUser.name || 'Student';
    if (profileEmail) {
        profileEmail.innerHTML = `
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"
                fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
                stroke-linejoin="round">
                <path d="M4 4h16v16H4z"></path>
                <path d="m22 6-10 7L2 6"></path>
            </svg>
            ${escapeHtml(currentUser.email || 'No email on file')}
        `;
    }
    if (profileAvatar) {
        profileAvatar.textContent = (currentUser.name || 'Student').trim().split(/\s+/)
            .slice(0, 2).map(word => Array.from(word)[0] || '').join('').toUpperCase();
    }

    const profileMemberSince = document.getElementById('profileMemberSince');
    if (profileMemberSince) {
        profileMemberSince.textContent = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    }

    // Load preferences
    document.querySelectorAll('.toggle[data-pref]').forEach(toggle => {
        const prefName = toggle.dataset.pref;
        const val = localStorage.getItem(`cc_pref_${prefName}`);
        if (val === 'true' || (val === null && prefName !== 'darkmode')) {
            toggle.classList.add('active'); // default true except darkmode
        } else {
            toggle.classList.remove('active');
        }
        toggle.setAttribute('aria-checked', String(toggle.classList.contains('active')));
    });

    // Render Watchlist
    const watchlistGrid = document.getElementById('watchlistGrid');
    if (watchlistGrid) {
        let watchlist = [];
        try { watchlist = JSON.parse(localStorage.getItem('cc_watchlist')) || []; } catch(e){}
        
        if (watchlist.length === 0) {
            watchlistGrid.innerHTML = '<p>No items in your watchlist yet.</p>';
        } else {
            watchlistGrid.innerHTML = '';
            watchlist.forEach(id => {
                const item = items.find(i => i.id === id);
                if (!item) return;
                
                const card = document.createElement('div');
                card.className = 'watch-card';
                card.innerHTML = `
                    <div class="watch-img bg-gray" style="display:flex;align-items:center;justify-content:center;font-size:1.5rem;">${item.emoji||''}</div>
                    <div class="watch-info">
                        <strong>${escapeHtml(item.name)}</strong>
                        <span><svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg> ${escapeHtml(item.location)}</span>
                    </div>
                    <button class="remove-watch-btn" data-id="${item.id}" style="border:none;background:none;color:var(--text-muted);cursor:pointer;font-size:0.8rem;text-decoration:underline;">Remove</button>
                `;
                watchlistGrid.appendChild(card);
            });
        }
    }
}

async function checkAuth() {
    const token = getToken();
    if (!token) {
        currentUser = null;
        updateAuthUI();
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/api/auth/me`, {
            headers: authHeaders(),
        });
        if (res.ok) {
            const user = await res.json();
            if (token !== getToken()) return;
            currentUser = user;
        } else if (res.status === 401 && token === getToken()) {
            clearToken();
            currentUser = null;
        }
    } catch (_) {
        if (token !== getToken()) return;
        currentUser = null;
    }
    updateAuthUI();
}

function requireAuthAction(actionName, resume = null) {
    if (!currentUser || !getToken()) {
        pendingAuthAction = resume;
        openAuthModal(actionName);
        return false;
    }
    return true;
}

function requireParticipation(actionName, resume) {
    if (!requireAuthAction(actionName, resume)) return false;
    if (currentUser.verificationRequired) {
        pendingAuthAction = resume;
        openCampusDialog();
        return false;
    }
    return true;
}

function resumeAuthAction() {
    const resume = pendingAuthAction;
    pendingAuthAction = null;
    resume?.();
}

function signOut() {
    const headers = authHeaders();
    clearToken();
    currentUser = null;
    pendingAuthAction = null;
    activeVerifyItem = null;
    successContactValue.textContent = '';
    emailContactBtn.removeAttribute('href');
    closeItemDialog();
    showView('main');
    updateAuthUI();
    showToast('Signed out');
    fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', headers })
        .then(response => {
            if (!response.ok && response.status !== 401) throw new Error('Could not revoke session');
        })
        .catch(() => showToast('Signed out of this tab. The server could not revoke the session.'));
}

// ── Auth Modal ───────────────────────────────────────────────
function openDialog(dialog, focusTarget) {
    dialog.classList.add('active');
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = 'hidden';
    focusTarget?.focus();
}

function closeDialog(dialog) {
    if (!dialog.open) return;
    dialog.close();
    dialog.classList.remove('active');
    document.body.style.overflow = document.querySelector('dialog[open]') ? 'hidden' : '';
}

function openAuthModal(actionName) {
    document.getElementById('authTitle').textContent = typeof actionName === 'string'
        ? `Sign in to ${actionName}` : 'Sign in to FoundIt';
    loginError.style.display = 'none';
    registerError.style.display = 'none';
    openDialog(authModal, authModal.querySelector('form[style*="flex"] input') || document.getElementById('loginEmail'));
}

function closeAuthModal(keepAction = false) {
    closeDialog(authModal);
    if (!keepAction) pendingAuthAction = null;
    loginForm.reset();
    registerForm.reset();
    loginError.style.display = 'none';
    registerError.style.display = 'none';
}

function openCampusDialog() {
    campusError.hidden = true;
    campusStatus.textContent = '';
    campusForm.reset();
    campusForm.hidden = !currentUser.campusEligible;
    document.getElementById('campusInstructions').textContent = currentUser.campusEligible
        ? 'Send a code to your campus inbox, then enter it here to continue.'
        : 'To report or claim an item, sign in with an email from a participating campus.';
    openDialog(campusDialog, document.getElementById(campusForm.hidden ? 'closeCampusBtn' : 'sendCampusCode'));
}

function closeCampusDialog() {
    pendingAuthAction = null;
    closeDialog(campusDialog);
}

function completeSignIn(data) {
    setToken(data.token);
    currentUser = data.user;
    closeAuthModal(true);
    updateAuthUI();
    if (pendingAuthAction) resumeAuthAction();
    else document.getElementById('profileTriggerBtn')?.focus();
}

function recoverParticipation(error, resume) {
    if (error.status === 401) {
        clearToken();
        currentUser = null;
        updateAuthUI();
        pendingAuthAction = resume;
        openAuthModal();
        return true;
    }
    if (error.code === 'CAMPUS_VERIFICATION_REQUIRED') {
        currentUser.verificationRequired = true;
        pendingAuthAction = resume;
        openCampusDialog();
        return true;
    }
    return false;
}

// ── API Calls ────────────────────────────────────────────────
async function fetchItems(append = false) {
    clearTimeout(debounceTimer);
    listRequest?.abort();
    const request = new AbortController();
    listRequest = request;
    const offset = append ? currentOffset + PAGE_SIZE : 0;
    const loadBtn = document.getElementById('loadMoreBtn');
    const errorState = document.getElementById('itemsError');
    const announcement = document.getElementById('itemsAnnouncement');
    errorState.hidden = true;
    emptyState.style.display = 'none';
    loadingState.style.display = append ? 'none' : 'block';
    itemsGrid.setAttribute('aria-busy', 'true');
    isLoadingMore = append;
    loadBtn.disabled = true;
    if (append) loadBtn.textContent = 'Loading…';

    try {
        const params = new URLSearchParams();
        if (activeTab !== 'all') params.set('type', activeTab);
        if (activeCategory !== 'all') params.set('category', activeCategory);
        if (searchQuery.trim()) params.set('q', searchQuery.trim());
        if (activeLocation.trim()) params.set('location', activeLocation.trim());
        params.set('status', activeStatus);
        
        params.set('limit', PAGE_SIZE);
        params.set('offset', offset);

        const res = await fetch(`${API_BASE}/api/items?${params.toString()}`, { signal: request.signal });
        if (!res.ok) throw new Error('Failed to fetch items');
        const data = await res.json();
        if (listRequest !== request || request.signal.aborted) return;

        const { items: pageItems, total, hasMore: pageHasMore } = Array.isArray(data)
            ? { items: data, hasMore: false }
            : data ?? {};
        if (!Array.isArray(pageItems)) throw new Error('Invalid item response');
        const mappedItems = pageItems.map(mapItem);
        hasMore = typeof pageHasMore === 'boolean'
            ? pageHasMore
            : Number.isFinite(total) && offset + pageItems.length < total;
        currentOffset = offset;
        items = append ? [...items, ...mappedItems] : mappedItems;
        
        const statsSection = document.querySelector('.stats-section');
        if (statsSection) {
            statsSection.style.display = searchQuery.trim() ? 'none' : '';
        }

        renderItems();
        loadBtn.style.display = hasMore ? 'inline-block' : 'none';
        announcement.textContent = items.length ? `${items.length} reports shown.` : 'No matching reports.';
    } catch {
        if (listRequest !== request || request.signal.aborted) return;
        retryAppend = append;
        loadBtn.style.display = 'none';
        document.getElementById('itemsErrorMessage').textContent = append
            ? 'Could not load more reports. Try again.'
            : 'Could not load reports for these filters. Try again.';
        errorState.hidden = false;
    } finally {
        if (listRequest === request && !request.signal.aborted) {
            listRequest = null;
            loadingState.style.display = 'none';
            itemsGrid.setAttribute('aria-busy', 'false');
            loadBtn.disabled = false;
            loadBtn.textContent = 'Load more';
            isLoadingMore = false;
        }
    }
}

function scheduleReportSearch() {
    listRequest?.abort();
    document.getElementById('loadMoreBtn').disabled = true;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => fetchItems(), 300);
}

async function readResponse(response, fallback) {
    if (response.status === 204) return null;
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        throw Object.assign(new Error(data?.error || fallback), {
            status: response.status, code: data?.code, field: data?.field,
        });
    }
    if (data === null) throw new Error(fallback);
    return data;
}

async function createItem(formData) {
    const res = await fetch(`${API_BASE}/api/items`, {
        method: 'POST',
        headers: authHeaders(),
        body: formData,
    });

    return readResponse(res, 'Could not submit the report. Try again.');
}

async function claimItem(itemId, answer) {
    const res = await fetch(`${API_BASE}/api/items/${itemId}/claim`, {
        method: 'PATCH',
        headers: {
            'Content-Type': 'application/json',
            ...authHeaders(),
        },
        body: JSON.stringify({ answer }),
    });

    return readResponse(res, 'Could not submit the claim. Try again.');
}

async function readApi(path, method = 'GET', body) {
    const response = await fetch(`${API_BASE}/api/${path}`, {
        method,
        headers: { ...authHeaders(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    return readResponse(response, 'Could not complete this request. Try again.');
}

function renderClaims(list, claims, incoming) {
    if (!claims.length) {
        list.textContent = incoming ? 'No claims on your reports yet.' : "You haven’t claimed any items yet.";
        return;
    }
    list.innerHTML = claims.map(claim => {
        const pending = claim.status === 'claimed';
        const contact = incoming ? claim.claimed_by_email : claim.contact_info;
        const status = pending ? 'Ready for handoff' : claim.status === 'returned' ? 'Returned' : 'Closed';
        const contactName = incoming ? claim.claimed_by_name : claim.contact_name;
        return `
            <article class="notification-card">
                <div class="notif-content">
                    <div class="notif-header">
                        <h4>${escapeHtml(claim.title)}</h4>
                        <span class="notif-time">${status}</span>
                    </div>
                    ${pending ? `<p>Arrange the handoff${contactName ? ` with ${escapeHtml(contactName)}` : ''}.</p>` : ''}
                    ${pending && contact ? `<p>Contact: ${escapeHtml(contact)}</p>` : ''}
                    ${pending && incoming ? `<button type="button" class="notif-action-btn primary"
                        data-return-item="${escapeHtml(claim.id)}">Mark as returned</button>` : ''}
                </div>
            </article>`;
    }).join('');
}

async function loadClaimActivity(showLoading = false) {
    const request = ++activityRequest;
    const incoming = document.getElementById('incomingClaims');
    const outgoing = document.getElementById('outgoingClaims');
    const review = document.getElementById('reviewClaims');
    const badge = document.getElementById('notificationBadge');
    if (!currentUser) {
        badge.style.display = 'none';
        [incoming, outgoing, review].forEach(list => list.replaceChildren());
        return;
    }
    if (showLoading) [incoming, outgoing, review].forEach(list => { list.textContent = 'Loading claims…'; });

    await Promise.all([
        readApi('matches/incoming').then(claims => {
            if (request !== activityRequest) return;
            renderClaims(incoming, claims, true);
            renderClaims(review, claims, true);
            const pending = new Set(claims.filter(claim => claim.status === 'claimed').map(claim => claim.id)).size;
            badge.textContent = pending;
            badge.style.display = pending ? 'flex' : 'none';
        }).catch(() => {
            if (request !== activityRequest) return;
            badge.style.display = 'none';
            incoming.textContent = review.textContent = 'Could not load claims on your reports.';
        }),
        readApi('matches/my').then(claims => {
            if (request === activityRequest) renderClaims(outgoing, claims, false);
        }).catch(() => {
            if (request === activityRequest) outgoing.textContent = 'Could not load the items you claimed.';
        }),
    ]);
}

async function confirmReturn(button) {
    if (!requireAuthAction('confirm this return')) return;
    if (!window.confirm('Has this item been handed back to its owner?')) return;
    button.disabled = true;
    try {
        await readApi(`items/${button.dataset.returnItem}/return`, 'PATCH');
        if (itemDialog.contains(button)) closeItemDialog();
        showToast('Item marked as returned.');
        loadClaimActivity();
        fetchItems();
        updateStats();
    } catch (err) {
        showToast(err.message);
    } finally {
        button.disabled = false;
    }
}

// ── Initialize ───────────────────────────────────────────────
async function init() {
    localStorage.removeItem('cc_token'); // Clear sessions issued by the previous release.
    if (localStorage.getItem('cc_pref_darkmode') === 'true') {
        document.documentElement.setAttribute('data-theme', 'dark');
    }
    setupEventListeners();
    fetchItems();
    updateStats();
    await checkAuth();
}

// ── Render Logic ─────────────────────────────────────────────
function renderItems() {
    itemsGrid.innerHTML = '';

    // Items already filtered server-side; just render them
    const filteredItems = items;

    if (filteredItems.length === 0) {
        itemsGrid.style.display = 'none';
        emptyState.style.display = 'block';
    } else {
        itemsGrid.style.display = 'grid';
        emptyState.style.display = 'none';

        filteredItems.forEach((item, index) => {
            const card = document.createElement('div');
            card.className = `item-card`;
            card.tabIndex = 0;
            card.setAttribute('role', 'button');
            card.setAttribute('aria-label', `Open details for ${item.name}`);
            card.style.animationDelay = `${index * 0.05}s`;

            const dateStr = formatItemDate(item.date);
            const cardMedia = item.image
                ? `<div class="item-photo"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}"></div>`
                : `<div class="item-icon-wrapper">${categoryIcons[item.category] || categoryIcons['other']}</div>`;

            card.innerHTML = `
                <div class="item-card-image-container">
                    ${cardMedia}
                    <div class="item-status ${item.type}">${escapeHtml(item.type)}${item.status === 'active' ? '' : ` · ${escapeHtml(item.status)}`}</div>
                </div>
                <div class="item-card-content">
                    <h3 class="item-title">${escapeHtml(item.name)}</h3>
                    <p class="item-desc">${escapeHtml(item.description)}</p>
                    
                    <div class="item-meta">
                        <div class="meta-row">
                            ${pinIcon}
                            <span>${escapeHtml(item.location)}</span>
                        </div>
                        <div class="meta-row">
                            ${clockIcon}
                            <span>${dateStr}</span>
                        </div>
                    </div>
                </div>
            `;

            card.addEventListener('click', () => openItemDialog(item));
            card.addEventListener('keydown', (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    openItemDialog(item);
                }
            });

            itemsGrid.appendChild(card);
        });
    }
}

async function updateStats() {
    const counters = [statActive, statReturned, document.getElementById('impactReturned')];
    try {
        const { active, returned } = await readApi('items/stats');
        [active, returned, returned].forEach((count, index) => {
            counters[index].textContent = count.toLocaleString();
        });
    } catch (_) {
        counters.forEach(counter => { counter.textContent = '—'; });
    }
}

// ── Event Listeners ──────────────────────────────────────────
function setupEventListeners() {
    const filterButtons = document.querySelectorAll('.tab-btn[data-tab], .cat-btn[data-cat], .cat-btn[data-status], .auth-tab-btn');
    function selectButton(buttons, selected) {
        buttons.forEach(button => {
            const active = selected ? button === selected : button.classList.contains('active');
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
    }
    selectButton(filterButtons);
    for (const [dialog, close] of [
        [formPanel, closePanel], [itemDialog, closeItemDialog],
        [authModal, closeAuthModal], [campusDialog, closeCampusDialog],
    ]) {
        dialog.addEventListener('cancel', event => {
            event.preventDefault();
            close();
        });
        dialog.addEventListener('click', event => {
            if (event.target !== dialog) return;
            const { left, top, right, bottom } = dialog.getBoundingClientRect();
            if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) close();
        });
    }
    // Navigation Links
    const navLinks = document.querySelectorAll('.nav-link[data-nav]');
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const viewName = link.dataset.nav;
            showView(viewName);
        });
    });

    document.addEventListener('click', event => {
        const button = event.target.closest('[data-return-item]');
        if (button) confirmReturn(button);
    });

    const navReportBtn = document.getElementById('navReportBtn');
    if (navReportBtn) {
        navReportBtn.addEventListener('click', (e) => {
            e.preventDefault();
            openPanel();
        });
    }

    // Tabs
    tabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            selectButton(tabBtns, btn);
            activeTab = btn.dataset.tab;

            // The sliding indicator only exists in older layouts — guard it.
            if (tabIndicator) {
                if (activeTab === 'found') {
                    tabIndicator.style.transform = 'translateX(100%)';
                } else {
                    tabIndicator.style.transform = 'translateX(0)';
                }
            }

            fetchItems(); // Re-fetch from API with new filter
        });
    });

    // Preferences Toggles
    document.querySelectorAll('.toggle[data-pref]').forEach(toggle => {
        toggle.addEventListener('click', () => {
            const prefName = toggle.dataset.pref;
            const isNowActive = !toggle.classList.contains('active');
            
            if (isNowActive) {
                toggle.classList.add('active');
            } else {
                toggle.classList.remove('active');
            }
            
            localStorage.setItem(`cc_pref_${prefName}`, isNowActive);
            toggle.setAttribute('aria-checked', String(isNowActive));
            
            if (prefName === 'darkmode') {
                if (isNowActive) {
                    document.documentElement.setAttribute('data-theme', 'dark');
                } else {
                    document.documentElement.setAttribute('data-theme', 'light');
                }
            }
        });
    });

    // Categories
    catBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            selectButton(catBtns, btn);
            activeCategory = btn.dataset.cat;
            fetchItems(); // Re-fetch from API with new filter
        });
    });

    // Search with debounce (300ms)
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        scheduleReportSearch();
    });

    // Location Filter with debounce (300ms)
    const locationFilter = document.getElementById('locationFilter');
    if (locationFilter) {
        locationFilter.addEventListener('input', (e) => {
            activeLocation = e.target.value;
            scheduleReportSearch();
        });
    }

    // Status Filter
    const statusBtns = document.querySelectorAll('#statusFilter .cat-btn');
    if (statusBtns.length > 0) {
        statusBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                selectButton(statusBtns, btn);
                activeStatus = btn.dataset.status;
                fetchItems();
            });
        });
    }

    // Load More Button
    const loadMoreBtn = document.getElementById('loadMoreBtn');
    if (loadMoreBtn) {
        loadMoreBtn.addEventListener('click', () => {
            if (hasMore && !isLoadingMore) {
                fetchItems(true);
            }
        });
    }
    document.getElementById('retryItemsBtn').addEventListener('click', () => fetchItems(retryAppend));


    // Form Panel — require auth
    fabBtn.addEventListener('click', openPanel);
    closePanelBtn.addEventListener('click', closePanel);
    itemImageInput.addEventListener('change', handleImageSelection);
    removeImageBtn.addEventListener('click', clearSelectedImage);

    // Detail Dialog
    closeDialogBtn.addEventListener('click', closeItemDialog);
    dialogContent.addEventListener('click', (event) => {
        const actionButton = event.target.closest('[data-dialog-action]');
        if (!actionButton) return;
        initiateVerification(dialogItem);
    });

    // Verification View
    verifyBackBtn.addEventListener('click', () => showView('main'));
    submitVerifyBtn.addEventListener('click', submitVerification);
    if (cancelVerifyBtn) cancelVerifyBtn.addEventListener('click', () => showView('main'));
    verifyAnswerInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitVerification();
    });

    // Success View
    successDoneBtn.addEventListener('click', () => {
        showView('activity');
        activeVerifyItem = null;
    });

    // Report Form Submit — POST to API
    reportForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const resume = () => reportForm.requestSubmit();
        if (!requireParticipation('submit a report', resume)) return;

        const submitBtn = reportForm.querySelector('.submit-btn');
        if (submitBtn.disabled) return;
        reportError.hidden = true;
        reportForm.querySelectorAll('[aria-describedby="reportError"]').forEach(field => {
            field.removeAttribute('aria-describedby');
            field.removeAttribute('aria-invalid');
        });
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';
        const token = getToken();

        try {
            const formData = new FormData();
            formData.append('type', document.querySelector('input[name="reportType"]:checked').value);
            formData.append('title', document.getElementById('itemName').value);
            formData.append('category', document.getElementById('itemCategory').value);
            formData.append('date_reported', document.getElementById('itemDate').value);
            formData.append('location', document.getElementById('itemLocation').value);
            formData.append('description', document.getElementById('itemDesc').value);
            formData.append('contact_info', document.getElementById('contactInfo').value);
            formData.append('verification_question', document.getElementById('verificationQuestion').value);
            formData.append('secret_answer', document.getElementById('verificationAnswer').value);

            const category = document.getElementById('itemCategory').value;
            formData.append('emoji', categoryIcons[category] || '📦');

            // Attach image file if selected
            if (selectedImageFile) {
                formData.append('image', selectedImageFile);
            }

            const newApiItem = await createItem(formData);
            if (token !== getToken()) return;
            const newItem = mapItem(newApiItem);

            // Switch to the tab of the submitted item
            const targetTabBtn = document.querySelector(`.tab-btn[data-tab="${newItem.type}"]`);
            if (targetTabBtn) {
                targetTabBtn.click(); // This triggers fetchItems()
            } else {
                fetchItems();
            }

            closePanel();
            reportForm.reset();
            clearSelectedImage();
            showToast('Item reported successfully!');
            updateStats();
            if (newItem.type === 'lost') openItemDialog(newItem);
        } catch (err) {
            if (token !== getToken()) return;
            if (recoverParticipation(err, resume)) return;
            reportError.textContent = err instanceof TypeError
                ? 'Could not reach FoundIt. Your report is still here. Try again.'
                : err.message || 'Could not submit the report. Try again.';
            reportError.hidden = false;
            const field = document.getElementById(err.field === 'reportType' ? 'typeLost' : err.field);
            if (field && reportForm.contains(field)) {
                field.setAttribute('aria-invalid', 'true');
                field.setAttribute('aria-describedby', 'reportError');
                field.focus();
            }
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Submit Report';
        }
    });

    // Auth Modal Events
    closeAuthBtn.addEventListener('click', () => closeAuthModal());
    document.getElementById('closeCampusBtn').addEventListener('click', closeCampusDialog);
    const sendCodeBtn = document.getElementById('sendCampusCode');
    sendCodeBtn.addEventListener('click', async () => {
        sendCodeBtn.disabled = true;
        campusError.hidden = true;
        campusStatus.textContent = 'Sending code…';
        try {
            await readApi('auth/verification/send', 'POST');
            campusStatus.textContent = 'Code sent. Check your campus inbox.';
            if (campusDialog.open) document.getElementById('campusCode').focus();
        } catch (err) {
            campusStatus.textContent = '';
            campusError.textContent = err.message;
            campusError.hidden = false;
        } finally {
            sendCodeBtn.disabled = false;
        }
    });
    campusForm.addEventListener('submit', async event => {
        event.preventDefault();
        const submit = campusForm.querySelector('[type="submit"]');
        submit.disabled = true;
        campusError.hidden = true;
        try {
            currentUser = await readApi('auth/verification/confirm', 'POST', {
                code: document.getElementById('campusCode').value,
            });
            closeDialog(campusDialog);
            showToast('Campus email verified');
            resumeAuthAction();
        } catch (err) {
            campusError.textContent = err.message;
            campusError.hidden = false;
        } finally {
            submit.disabled = false;
        }
    });

    // Auth Tabs
    authTabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            selectButton(authTabBtns, btn);
            const tab = btn.dataset.authTab;

            if (tab === 'login') {
                loginForm.style.display = 'flex';
                registerForm.style.display = 'none';
                authTabIndicator.style.transform = 'translateX(0)';
            } else {
                loginForm.style.display = 'none';
                registerForm.style.display = 'flex';
                authTabIndicator.style.transform = 'translateX(100%)';
            }
            loginError.style.display = 'none';
            registerError.style.display = 'none';
        });
    });

    // Login Form
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginError.style.display = 'none';
        const btn = loginForm.querySelector('.submit-btn');
        btn.disabled = true;
        btn.textContent = 'Signing in...';

        try {
            const res = await fetch(`${API_BASE}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: document.getElementById('loginEmail').value,
                    password: document.getElementById('loginPassword').value,
                }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Login failed');

            completeSignIn(data);
        } catch (err) {
            loginError.textContent = err.message;
            loginError.style.display = 'block';
        } finally {
            btn.disabled = false;
            btn.textContent = 'Sign In';
        }
    });

    // Register Form
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        registerError.style.display = 'none';
        const btn = registerForm.querySelector('.submit-btn');
        btn.disabled = true;
        btn.textContent = 'Creating account...';

        try {
            const res = await fetch(`${API_BASE}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: document.getElementById('registerName').value,
                    email: document.getElementById('registerEmail').value,
                    password: document.getElementById('registerPassword').value,
                }),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Registration failed');

            completeSignIn(data);
        } catch (err) {
            registerError.textContent = err.message;
            registerError.style.display = 'block';
        } finally {
            btn.disabled = false;
            btn.textContent = 'Create Account';
        }
    });

    // Sign in button (initial)
    signInBtn.addEventListener('click', openAuthModal);

    // Notification Bell Click Handler
    const notificationBellBtn = document.getElementById('notificationBellBtn');
    if (notificationBellBtn) {
        notificationBellBtn.addEventListener('click', (e) => {
            e.preventDefault();
            showView('activity');
        });
    }
}

// ── Image Handling ───────────────────────────────────────────
function handleImageSelection(event) {
    const file = event.target.files[0];
    if (!file) {
        clearSelectedImage();
        return;
    }

    if ((file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
        || file.size > 5 * 1024 * 1024) {
        clearSelectedImage();
        reportError.textContent = 'Choose a JPEG, PNG, or WebP photo no larger than 5 MB.';
        reportError.hidden = false;
        return;
    }

    reportError.hidden = true;
    selectedImageFile = file;

    const reader = new FileReader();
    reader.addEventListener('load', () => {
        if (selectedImageFile !== file) return;
        imagePreviewImg.src = reader.result;
        imagePreview.hidden = false;
    });
    reader.readAsDataURL(file);
}

function clearSelectedImage() {
    selectedImageFile = null;
    itemImageInput.value = '';
    imagePreviewImg.removeAttribute('src');
    imagePreview.hidden = true;
}

// ── Item Dialog ──────────────────────────────────────────────
function openItemDialog(item) {
    activeDialogItemId = item.id;
    dialogItem = item;
    const ownReport = currentUser && currentUser.id === item.reportedBy;
    const available = item.status === 'active' && new Date(item.expiresAt) > new Date();
    const showSuggestions = ownReport && item.type === 'lost' && available;
    const action = getDialogAction(item);
    const dateStr = formatItemDate(item.date, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    });
    const dialogMedia = item.image
        ? `<div class="dialog-photo"><img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}"></div>`
        : `<div class="dialog-icon">${categoryIcons[item.category] || categoryIcons['other']}</div>`;

    dialogContent.innerHTML = `
        <div class="dialog-hero ${item.type}">
            ${dialogMedia}
            <div>
                <span class="item-status ${item.type}">${escapeHtml(item.type)} item</span>
                <h2 id="dialogTitle">${escapeHtml(item.name)}</h2>
                <p>${escapeHtml(item.description)}</p>
            </div>
        </div>
        <div class="dialog-details">
            <div>
                <span>Category</span>
                <strong>${escapeHtml(item.category)}</strong>
            </div>
            <div>
                <span>Date</span>
                <strong>${dateStr}</strong>
            </div>
            <div>
                <span>Location</span>
                <strong>${escapeHtml(item.location)}</strong>
            </div>
            <div>
                <span>Status</span>
                <strong>${escapeHtml(item.status)}</strong>
            </div>
        </div>
        ${available && !ownReport ? `<div class="dialog-action-box">
            <p>${action.note}</p>
            <button type="button" class="submit-btn dialog-action-btn" data-dialog-action="claim">
                ${action.label}
            </button>
        </div>` : ''}
        ${ownReport && item.status === 'claimed' ? `<div class="dialog-action-box">
            <p>Confirm the return after the handoff.</p>
            <button type="button" class="submit-btn dialog-action-btn"
                data-return-item="${escapeHtml(item.id)}">Mark as returned</button>
        </div>` : ''}
        ${showSuggestions ? `<section class="dialog-action-box dialog-suggestions">
            <h3>Suggested matches</h3>
            <div class="notification-list" id="suggestedMatches" aria-live="polite">Looking for found items…</div>
        </section>` : ''}
    `;

    openDialog(itemDialog, closeDialogBtn);
    if (showSuggestions) loadSuggestions(item.id, dialogContent.querySelector('#suggestedMatches'));
}

async function loadSuggestions(itemId, list) {
    try {
        const suggestions = await readApi(`items/${itemId}/suggestions`);
        if (!list.isConnected || activeDialogItemId !== itemId) return;
        if (!suggestions.length) {
            list.textContent = 'No similar found reports yet. Check back as new reports come in.';
            return;
        }
        list.replaceChildren(...suggestions.map(suggestion => {
            const item = mapItem(suggestion);
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'cat-btn';
            button.textContent = `${item.name} · ${item.location}`;
            button.addEventListener('click', () => openItemDialog(item));
            return button;
        }));
    } catch (_) {
        if (list.isConnected) list.textContent = 'Could not load suggested matches.';
    }
}

function closeItemDialog() {
    activeDialogItemId = null;
    dialogItem = null;
    closeDialog(itemDialog);
}

// ── Views ────────────────────────────────────────────────────
function showView(viewName) {
    const aliases = {
        inbox: 'activity',
        claims: 'review-claims',
    };
    viewName = aliases[viewName] || viewName;

    if (['profile', 'activity', 'review-claims'].includes(viewName)) {
        const actionName = viewName === 'profile'
            ? 'view your profile'
            : viewName === 'activity'
                ? 'view activity'
                : 'review claims';
        if (!requireAuthAction(actionName, () => showView(viewName))) return;
    }

    if (viewName === 'verification' && !activeVerifyItem) return;

    // Hide all views
    [mainView, verificationView, successView, profileView, activityView, reviewClaimsView, impactView].forEach(view => {
        if (view) view.classList.remove('active-view');
    });
    
    // Dynamically show/hide Review Claims in top nav
    const reviewClaimsLink = document.getElementById('navReviewClaimsBtn');
    if (reviewClaimsLink) {
        if (viewName === 'activity' || viewName === 'review-claims') {
            reviewClaimsLink.style.display = 'block';
        } else {
            reviewClaimsLink.style.display = 'none';
        }
    }
    
    // Update active state in nav
    document.querySelectorAll('.nav-link[data-nav]').forEach(link => {
        if (link.dataset.nav === viewName) {
            link.classList.add('active');
        } else {
            link.classList.remove('active');
        }
    });

    if (viewName === 'main') {
        mainView.classList.add('active-view');
    } else if (viewName === 'profile') {
        renderProfile();
        profileView.classList.add('active-view');
    } else if (viewName === 'activity') {
        activityView.classList.add('active-view');
        loadClaimActivity(true);
    } else if (viewName === 'review-claims') {
        reviewClaimsView.classList.add('active-view');
        loadClaimActivity(true);
    } else if (viewName === 'verification') {
        if (verifyAnswerInput) {
            verifyAnswerInput.value = '';
            verifyAnswerInput.classList.remove('input-error', 'input-success');
        }
        verifyErrorMsg.hidden = true;
        verificationView.classList.add('active-view');
        if (verifyAnswerInput) verifyAnswerInput.focus();
    } else if (viewName === 'success') {
        successView.classList.add('active-view');
    } else if (viewName === 'impact') {
        impactView.classList.add('active-view');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
}

// ── Verification Flow ────────────────────────────────────────
function populateVerification(item) {
    const verifyMedia = item.image
        ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}">`
        : `<div class="verify-item-icon">${categoryIcons[item.category] || categoryIcons['other']}</div>`;
    if (verifyItemMedia) verifyItemMedia.innerHTML = verifyMedia;
    if (verifySummaryIcon) verifySummaryIcon.innerHTML = verifyMedia;

    if (verifyItemType) {
        verifyItemType.className = `item-status ${item.type}`;
        verifyItemType.textContent = `${item.type} item`;
    }
    if (verifyBadge) {
        verifyBadge.className = `verify-badge ${item.type}`;
        verifyBadge.textContent = `${item.type} item`;
    }

    verifyItemName.textContent = item.name;
    if (verifyItemDesc) verifyItemDesc.textContent = item.description;

    if (verifyItemCategory) verifyItemCategory.textContent = item.category;
    if (verifyItemDate) {
        verifyItemDate.textContent = formatItemDate(item.date, {
            month: 'short',
            day: 'numeric',
            year: 'numeric'
        });
    }
    verifyItemLocation.textContent = item.location;

    const question = item.question || 'What color or distinguishing feature does this item have?';
    if (verifyQuestionLabel) verifyQuestionLabel.textContent = question;
    if (verifyQuestionText) verifyQuestionText.textContent = question;
}

function initiateVerification(item) {
    if (!item) return;
    if (!requireParticipation('claim this item', () => initiateVerification(item))) return;

    activeVerifyItem = item;
    populateVerification(item);

    closeItemDialog();
    showView('verification');
}

async function submitVerification() {
    const item = activeVerifyItem;
    if (!item || submitVerifyBtn.disabled || !requireParticipation('verify this claim', submitVerification)) return;

    const userAnswer = verifyAnswerInput.value.trim();
    if (!userAnswer) {
        verifyAnswerInput.classList.add('input-error');
        verifyErrorMsg.textContent = 'Enter your answer to continue.';
        verifyErrorMsg.hidden = false;
        return;
    }

    // Disable button during API call
    submitVerifyBtn.disabled = true;
    submitVerifyBtn.textContent = 'Verifying...';
    const token = getToken();

    try {
        const data = await claimItem(item.id, userAnswer);
        if (token !== getToken()) return;
        fetchItems();
        updateStats();
        loadClaimActivity();
        if (!verificationView.classList.contains('active-view') || activeVerifyItem !== item) return;

        verifyAnswerInput.classList.remove('input-error');
        verifyAnswerInput.classList.add('input-success');
        verifyErrorMsg.hidden = true;

        // Show success screen
        const contact = data.item.contact_info || '';
        const isEmail = /^[^\s@?,;&]+@[^\s@?,;&]+\.[^\s@?,;&]+$/.test(contact);
        successContactValue.textContent = contact;
        emailContactBtn.hidden = !isEmail;
        emailContactBtn.style.display = isEmail ? '' : 'none';
        if (isEmail) {
            emailContactBtn.href = `mailto:${encodeURIComponent(contact).replace('%40', '@')}?subject=${encodeURIComponent(`FoundIt claim: ${item.name}`)}`;
        } else {
            emailContactBtn.removeAttribute('href');
        }
        showView('success');
    } catch (err) {
        if (token !== getToken() || activeVerifyItem !== item) return;
        if (recoverParticipation(err, submitVerification)) return;
        verifyAnswerInput.classList.remove('input-success', 'input-error');
        void verifyAnswerInput.offsetWidth; // Force reflow
        verifyAnswerInput.classList.add('input-error');
        verifyErrorMsg.textContent = err.message;
        verifyErrorMsg.hidden = false;
    } finally {
        submitVerifyBtn.disabled = false;
        submitVerifyBtn.textContent = 'Submit Claim Request';
    }
}


// ── Panel ────────────────────────────────────────────────────
function openPanel() {
    if (!requireParticipation('report an item', openPanel)) return;
    openDialog(formPanel, document.getElementById('itemName'));
    document.body.classList.add('panel-open');
}

function closePanel() {
    closeDialog(formPanel);
    document.body.classList.remove('panel-open');
}

// ── Run ──────────────────────────────────────────────────────
function initFrontendFeatures() {
    document.querySelectorAll('.add-watchlist-btn').forEach(button => { button.style.display = 'none'; });

    // 1. Main "Filters" button toggles the advanced (location/status) filter row.
    const mainFilterBtn = document.querySelector('#main-view .filter-controls > .filter-btn');
    if (mainFilterBtn) {
        const advancedFilters = document.querySelector('#main-view .advanced-filters');
        mainFilterBtn.setAttribute('aria-expanded', String(!advancedFilters.hidden));
        mainFilterBtn.setAttribute('aria-controls', advancedFilters.id);
        mainFilterBtn.addEventListener('click', () => {
            advancedFilters.hidden = !advancedFilters.hidden;
            mainFilterBtn.setAttribute('aria-expanded', String(!advancedFilters.hidden));
        });
    }



    // 5. Watchlist Remove Button
    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('remove-watch-btn')) {
            const id = e.target.dataset.id;
            let watchlist = [];
            try { watchlist = JSON.parse(localStorage.getItem('cc_watchlist')) || []; } catch(e){}
            watchlist = watchlist.filter(wId => wId !== id);
            localStorage.setItem('cc_watchlist', JSON.stringify(watchlist));
            renderProfile();
        } else if (e.target.closest('.bookmark-btn')) {
            // "Watch" button on item cards
            const card = e.target.closest('.item-card') || e.target.closest('.dialog-content');
            if (card) {
                // Determine ID somehow. Dialog has id. Let's assume dialog for now.
                const titleEl = card.querySelector('h2') || card.querySelector('h3');
                if (titleEl) {
                    const item = items.find(i => i.name === titleEl.textContent);
                    if (item) {
                        let watchlist = [];
                        try { watchlist = JSON.parse(localStorage.getItem('cc_watchlist')) || []; } catch(e){}
                        if (!watchlist.includes(item.id)) {
                            watchlist.push(item.id);
                            localStorage.setItem('cc_watchlist', JSON.stringify(watchlist));
                            showToast('Added to watchlist');
                            renderProfile();
                        } else {
                            showToast('Already in your watchlist');
                        }
                    } else {
                        showToast('That item is not in the current listings');
                    }
                }
            }
        }
    });

    // 6. Edit Profile Form
    const editProfileBtn = document.getElementById('editProfileBtn');
    const editProfileForm = document.getElementById('editProfileForm');
    if (editProfileBtn && editProfileForm) {
        editProfileBtn.addEventListener('click', () => {
            editProfileForm.style.display = 'block';
            document.getElementById('editProfileNameInput').value = currentUser?.name || '';
        });
        document.getElementById('cancelProfileBtn').addEventListener('click', () => {
            editProfileForm.style.display = 'none';
        });
        document.getElementById('saveProfileBtn').addEventListener('click', () => {
            if (currentUser) {
                currentUser.name = document.getElementById('editProfileNameInput').value;
                renderProfile();
            }
            editProfileForm.style.display = 'none';
            showToast('Profile updated');
        });
    }


    // Keep the report labels specific to the selected type.
    const reportTypeRadios = document.querySelectorAll('input[name="reportType"]');
    reportTypeRadios.forEach(radio => {
        radio.addEventListener('change', () => {
            const isLost = document.querySelector('input[name="reportType"]:checked').value === 'lost';
            const dateLabel = document.getElementById('itemDateLabel');
            const locLabel = document.getElementById('itemLocationLabel');
            const vQ = document.getElementById('verificationQuestion');
            if (isLost) {
                locLabel.textContent = 'Where did you lose it?';
                dateLabel.textContent = 'When?';
                vQ.placeholder = 'e.g. What color is the case? What stickers are on it?';
            } else {
                locLabel.textContent = 'Where did you find it?';
                dateLabel.textContent = 'When did you find it?';
                vQ.placeholder = 'e.g., What small mark is on the case?';
            }
        });
    });
}

initFrontendFeatures();
init();
