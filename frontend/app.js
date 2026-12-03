// ═══════════════════════════════════════════════════════════════
//  CampusClaim — Frontend Application
//  Connects to Express backend via fetch() API calls
// ═══════════════════════════════════════════════════════════════

const API_BASE = 'https://foundit-web.onrender.com';

import { boardPath, defaultFilters, isPlainLinkClick, listingPath, readBoardFilters, readRoute } from './board-navigation.js';
import { canManageReport, categoryLabels, escapeHtml, formatItemDate, reportStatus, reportStatusLabel, renderBoardCard, renderClaims, renderOwnedReport, seedReferenceImage } from './report-ui.js';

// ── State ────────────────────────────────────────────────────
let items = [];
let filters = readBoardFilters(location.search);
let loadedBoardPath = null;
let currentView = 'main';
let currentRoute = 0;
let listingRequest = null;
let editingReport = null;
let removeExistingPhoto = false;
let ownedReports = [];
let ownedReportsRequest = 0;
const PAGE_SIZE = 12;
let hasMore = false;
let nextBoardOffset = 0;
let nextOwnedOffset = 0;
let retryBoardLimit = PAGE_SIZE;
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
const activityView = document.getElementById('activity-view');

const itemsGrid = document.getElementById('itemsGrid');
const emptyState = document.getElementById('emptyState');
const loadingState = document.getElementById('loadingState');
const tabBtns = document.querySelectorAll('.tab-btn');
const categoryFilter = document.getElementById('categoryFilter');
const locationFilter = document.getElementById('locationFilter');
const statusFilter = document.getElementById('statusFilter');
const advancedFilters = document.getElementById('advancedFilters');
const advancedFiltersBtn = document.getElementById('advancedFiltersBtn');
const searchInput = document.getElementById('searchInput');

const reportItemBtn = document.getElementById('reportItemBtn');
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

const verifyBackBtn = document.getElementById('verifyBackBtn');
const responseForm = document.getElementById('responseForm');
const verifyAnswerInput = document.getElementById('verifyAnswerInput');
const verifyErrorMsg = document.getElementById('verifyErrorMsg');
const submitVerifyBtn = document.getElementById('submitVerifyBtn');
const successDoneBtn = document.getElementById('successDoneBtn');

// Auth elements
const authArea = document.getElementById('authArea');
const signInBtn = document.getElementById('signInBtn');
const authModal = document.getElementById('authModal');
const emailDialog = document.getElementById('emailDialog');
const emailVerificationForm = document.getElementById('emailVerificationForm');
const emailVerificationStatus = document.getElementById('emailVerificationStatus');
const emailVerificationError = document.getElementById('emailVerificationError');
const verifyEmailBtn = document.getElementById('verifyEmailBtn');
const reportError = document.getElementById('reportError');
const closeAuthBtn = document.getElementById('closeAuthBtn');
const authTabBtns = document.querySelectorAll('.auth-tab-btn');
const authTabIndicator = document.querySelector('.auth-tab-indicator');
const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const loginError = document.getElementById('loginError');
const registerError = document.getElementById('registerError');
const guestLoginError = document.getElementById('guestLoginError');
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


function getDialogAction(item) {
    if (item.type === 'lost') {
        return {
            label: 'I found this item',
            note: 'Tell the reporter what you found so they can review your response.'
        };
    }
    return {
        label: 'This item is mine',
        note: 'Answer the verification question and send your claim for review.'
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
        referenceImage: seedReferenceImage(apiItem),
        question: apiItem.verification_question,
        status: reportStatus(apiItem),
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
        document.getElementById('profileTriggerBtn').addEventListener('click', () => navigateTo('profile'));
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
    profileName.textContent = currentUser.name || 'Guest';
    profileEmail.textContent = currentUser.email || 'Temporary guest session';
    profileAvatar.textContent = profileName.textContent.trim().split(/\s+/)
        .slice(0, 2).map(word => Array.from(word)[0] || '').join('').toUpperCase();

    verifyEmailBtn.hidden = !currentUser.email || currentUser.emailVerified;
    document.getElementById('profileEmailVerified').hidden = !currentUser.emailVerified;
    const darkMode = document.documentElement.dataset.theme === 'dark';
    const toggle = document.getElementById('darkModeBtn');
    toggle.classList.toggle('active', darkMode);
    toggle.setAttribute('aria-checked', String(darkMode));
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
    hideItemDialog();
    resetOwnedReports();
    configureReportForm();
    navigateTo('main');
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
    loginError.hidden = true;
    registerError.hidden = true;
    guestLoginError.hidden = true;
    openDialog(authModal, authModal.querySelector('form[style*="flex"] input') || document.getElementById('loginEmail'));
}

function closeAuthModal(keepAction = false) {
    closeDialog(authModal);
    if (!keepAction) pendingAuthAction = null;
    loginForm.reset();
    registerForm.reset();
    loginError.hidden = true;
    registerError.hidden = true;
    guestLoginError.hidden = true;
}

function openEmailDialog() {
    emailVerificationError.hidden = true;
    emailVerificationStatus.textContent = '';
    emailVerificationForm.reset();
    openDialog(emailDialog, document.getElementById('sendEmailCodeBtn'));
}

function closeEmailDialog() {
    closeDialog(emailDialog);
}

function completeSignIn(data) {
    setToken(data.token);
    currentUser = data.user;
    closeAuthModal(true);
    updateAuthUI();
    if (pendingAuthAction) resumeAuthAction();
    else if (['activity', 'profile'].includes(readRoute(location.pathname).view)) renderLocation(true);
    else document.getElementById('profileTriggerBtn')?.focus();
}

function recoverSignIn(error, resume) {
    if (error.status !== 401) return false;
    clearToken();
    currentUser = null;
    resetOwnedReports();
    updateAuthUI();
    pendingAuthAction = resume;
    openAuthModal();
    return true;
}

// ── API Calls ────────────────────────────────────────────────
async function fetchItems(append = false, requestedLimit = PAGE_SIZE) {
    clearTimeout(debounceTimer);
    listRequest?.abort();
    const request = new AbortController();
    listRequest = request;
    const offset = append ? nextBoardOffset : 0;
    const requestedPath = boardPath(filters);
    const limit = Math.max(1, Math.min(requestedLimit, 100));
    const loadBtn = document.getElementById('loadMoreBtn');
    const errorState = document.getElementById('itemsError');
    errorState.hidden = true;
    emptyState.hidden = true;
    loadingState.hidden = append;
    itemsGrid.setAttribute('aria-busy', 'true');
    loadBtn.disabled = true;
    if (append) loadBtn.textContent = 'Loading…';

    try {
        const params = new URLSearchParams(requestedPath.split('?')[1] || '');
        params.set('limit', String(limit));
        params.set('offset', String(offset));
        const res = await fetch(`${API_BASE}/api/items?${params}`, { signal: request.signal });
        if (!res.ok) throw new Error('Failed to fetch items');
        const data = await res.json();
        if (listRequest !== request || request.signal.aborted) return false;

        const { items: pageItems, total, hasMore: pageHasMore } = Array.isArray(data)
            ? { items: data, hasMore: false }
            : data ?? {};
        if (!Array.isArray(pageItems)) throw new Error('Invalid item response');

        const previousIds = new Set(append ? items.map(item => item.id) : []);
        const mapped = pageItems.map(mapItem).filter(item => !previousIds.has(item.id));
        nextBoardOffset = offset + pageItems.length;
        hasMore = pageItems.length > 0 && (typeof pageHasMore === 'boolean'
            ? pageHasMore
            : Number.isFinite(total) && nextBoardOffset < total);
        loadedBoardPath = requestedPath;
        items = append ? [...items, ...mapped] : mapped;
        renderItems(append ? mapped : null);
        loadBtn.hidden = !hasMore;
        const count = Number.isFinite(total) && total >= items.length ? total : items.length;
        const summary = count === 1 ? '1 report' : `${count} reports`;
        document.getElementById('itemsAnnouncement').textContent = hasMore ? `Showing ${items.length} of ${summary}` : summary;
        return true;
    } catch {
        if (listRequest !== request || request.signal.aborted) return false;
        retryAppend = append;
        retryBoardLimit = limit;
        loadBtn.hidden = true;
        document.getElementById('itemsErrorMessage').textContent = append
            ? 'Could not load more reports. Try again.'
            : 'Could not load reports for these filters. Try again.';
        errorState.hidden = false;
        return false;
    } finally {
        if (listRequest === request && !request.signal.aborted) {
            listRequest = null;
            loadingState.hidden = true;
            itemsGrid.setAttribute('aria-busy', 'false');
            loadBtn.disabled = false;
            loadBtn.textContent = 'Load more reports';
        }
    }
}

function syncFilterSummary() {
    const summary = [
        filters.type !== 'all' ? filters.type === 'lost' ? 'Lost reports' : 'Found reports' : '',
        categoryLabels[filters.category] || '',
        filters.status !== 'active' ? statusFilter.selectedOptions[0]?.textContent : '',
        filters.location.trim(),
        filters.q.trim() ? `Search “${filters.q.trim()}”` : '',
    ].filter(Boolean);
    const filterSummary = document.getElementById('filterSummary');
    filterSummary.textContent = summary.join(' · ');
    filterSummary.hidden = summary.length === 0;
    document.getElementById('clearFiltersBtn').hidden = summary.length === 0;
}

function syncBoardControls() {
    searchInput.value = filters.q;
    categoryFilter.value = filters.category;
    locationFilter.value = filters.location;
    statusFilter.value = filters.status;
    for (const button of tabBtns) {
        const selected = button.dataset.tab === filters.type;
        button.classList.toggle('active', selected);
        button.setAttribute('aria-pressed', String(selected));
    }
    if (filters.location || filters.status !== 'active') setAdvancedFilters(true);
    syncFilterSummary();
}

function setAdvancedFilters(open) {
    advancedFilters.hidden = !open;
    advancedFiltersBtn.setAttribute('aria-expanded', String(open));
}

function updateBoardFilters(changes, debounce = false) {
    Object.assign(filters, changes);
    syncFilterSummary();
    if (readRoute(location.pathname).view === 'main') {
        history.replaceState({ ...history.state, scroll: 0 }, '', boardPath(filters));
    }
    if (!debounce) {
        fetchItems();
        return;
    }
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

async function saveItem(formData, id) {
    const path = id ? `/items/${encodeURIComponent(id)}` : '/items';
    const res = await fetch(`${API_BASE}/api${path}`, {
        method: id ? 'PATCH' : 'POST',
        headers: authHeaders(),
        body: formData,
    });

    return readResponse(res, 'Could not save the report. Try again.');
}

async function readApi(path, method = 'GET', body) {
    const response = await fetch(`${API_BASE}/api/${path}`, {
        method,
        headers: { ...authHeaders(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    return readResponse(response, 'Could not complete this request. Try again.');
}

async function loadClaimActivity(showLoading = false) {
    const request = ++activityRequest;
    const incoming = document.getElementById('incomingClaims');
    const outgoing = document.getElementById('outgoingClaims');
    const badge = document.getElementById('notificationBadge');
    if (!currentUser) {
        badge.hidden = true;
        [incoming, outgoing].forEach(list => list.replaceChildren());
        return;
    }
    if (showLoading) [incoming, outgoing].forEach(list => { list.textContent = 'Loading responses…'; });

    await Promise.all([
        readApi('matches/incoming').then(claims => {
            if (request !== activityRequest) return;
            renderClaims(incoming, claims, true);
            const pending = claims.filter(claim => claim.match_state === 'pending' && claim.available).length;
            badge.textContent = pending;
            badge.hidden = pending === 0;
        }).catch(() => {
            if (request !== activityRequest) return;
            badge.hidden = true;
            incoming.innerHTML = 'Could not load responses to your reports. <button class="board-text-button" type="button" data-retry-claims>Try again</button>';
        }),
        readApi('matches/my').then(claims => {
            if (request === activityRequest) renderClaims(outgoing, claims, false);
        }).catch(() => {
            if (request === activityRequest) {
                outgoing.innerHTML = 'Could not load the responses you sent. <button class="board-text-button" type="button" data-retry-claims>Try again</button>';
            }
        }),
    ]);
}

function renderOwnedReports() {
    const list = document.getElementById('myReportsList');
    list.innerHTML = ownedReports.map(renderOwnedReport).join('');
    document.getElementById('myReportsStatus').textContent = ownedReports.length
        ? ''
        : 'You haven’t posted a report yet.';
}

async function loadOwnedReports(append = false) {
    if (!currentUser) return;
    const request = ++ownedReportsRequest;
    const token = getToken();
    const status = document.getElementById('myReportsStatus');
    const error = document.getElementById('myReportsError');
    const retry = document.getElementById('retryMyReports');
    const more = document.getElementById('moreMyReports');
    status.textContent = append ? 'Loading more reports…' : 'Loading your reports…';
    error.hidden = true;
    retry.hidden = true;
    more.disabled = true;

    try {
        // Keep all loaded rows when the user revisits the activity page.
        const limit = append ? PAGE_SIZE : Math.max(PAGE_SIZE, Math.min(ownedReports.length, 99));
        const offset = append ? nextOwnedOffset : 0;
        const data = await readApi(`items/mine?limit=${limit}&offset=${offset}`);
        if (request !== ownedReportsRequest || token !== getToken()) return;
        if (!Array.isArray(data.items)) throw new Error('Invalid report response');
        nextOwnedOffset = offset + data.items.length;
        if (append) {
            const ids = new Set(ownedReports.map(report => report.id));
            const additions = data.items.filter(report => !ids.has(report.id));
            ownedReports.push(...additions);
            document.getElementById('myReportsList')
                .insertAdjacentHTML('beforeend', additions.map(renderOwnedReport).join(''));
            status.textContent = '';
        } else {
            ownedReports = data.items;
            renderOwnedReports();
        }
        more.hidden = !data.hasMore;
    } catch (err) {
        if (request !== ownedReportsRequest || token !== getToken()) return;
        if (recoverSignIn(err, () => enterActivity())) return;
        status.textContent = '';
        error.textContent = append ? 'Could not load more of your reports.' : 'Could not load your reports.';
        error.hidden = false;
        retry.dataset.append = String(append);
        retry.hidden = false;
        more.hidden = true;
    } finally {
        if (request === ownedReportsRequest) more.disabled = false;
    }
}

function refreshOwnedReport(item) {
    const index = ownedReports.findIndex(report => report.id === item.id);
    if (index < 0) return;
    ownedReports[index] = item;
    const row = document.querySelector(`[data-report-id="${CSS.escape(item.id)}"]`)?.closest('.activity-row');
    if (row) row.outerHTML = renderOwnedReport(item);
    else renderOwnedReports();
}

function resetOwnedReports() {
    ownedReportsRequest++;
    ownedReports = [];
    nextOwnedOffset = 0;
    document.getElementById('myReportsList').replaceChildren();
    document.getElementById('myReportsStatus').textContent = '';
    for (const id of ['myReportsError', 'moreMyReports', 'retryMyReports']) {
        document.getElementById(id).hidden = true;
    }
}

function enterActivity() {
    loadOwnedReports();
    loadClaimActivity(true);
}

async function manageReport(button) {
    const { reportId: id, reportAction: action } = button.dataset;
    if (!requireAuthAction('manage your reports')) return;
    if (action === 'close' && !window.confirm('Close this report and remove it from active results? You can renew it later.')) return;
    button.disabled = true;
    const token = getToken();
    const error = document.getElementById('myReportsError');
    error.hidden = true;
    try {
        if (action === 'edit') {
            const item = await readApi(`items/${id}/manage`);
            if (token !== getToken() || currentView !== 'activity') return;
            if (!canManageReport(reportStatus(item))) throw new Error('This report already has a claim. Open claim activity to manage the handoff.');
            openEditPanel(item);
            return;
        }

        const item = await readApi(`items/${id}/${action}`, 'PATCH');
        if (token !== getToken()) return;
        refreshOwnedReport(item);
        document.getElementById('myReportsStatus').textContent = action === 'renew'
            ? `Report renewed. Expires ${formatItemDate(item.expires_at)}.`
            : 'Report closed. You can renew it at any time.';
        if (currentView === 'activity' && !button.isConnected) {
            const selector = `[data-report-action="renew"][data-report-id="${CSS.escape(id)}"]`;
            (document.querySelector(selector) || document.getElementById('myReportsTitle')).focus({ preventScroll: true });
        }
        fetchItems(false, Math.max(items.length, PAGE_SIZE));
        updateStats();
    } catch (err) {
        if (token !== getToken()) return;
        if (recoverSignIn(err, () => navigateTo('activity'))) return;
        error.textContent = err.message;
        error.hidden = false;
    } finally {
        if (button.isConnected) button.disabled = false;
    }
}

const responseActions = {
    approve: ['Approve this response and share your contact details for the handoff?', 'Handoff approved.'],
    decline: ['Decline this response?', 'Response declined.'],
    withdraw: ['Withdraw this response?', 'Response withdrawn.'],
    return: ['Has this item been handed back to its owner?', 'Item marked as returned.'],
};

async function updateHandoff(button) {
    if (!requireAuthAction('update this response')) return;
    const action = button.dataset.responseAction;
    const itemId = button.dataset.responseItem;
    const responseId = button.dataset.responseId;
    const [prompt, message] = responseActions[action];
    const reopen = button.hasAttribute('data-reopen');
    const question = reopen ? 'Cancel this handoff and reopen the report?' : prompt;
    if (!window.confirm(question)) return;

    const card = button.closest('[data-response-card]');
    const heading = card?.closest('#incomingClaims') ? 'incomingTitle' : 'outgoingTitle';
    const controls = card ? [...card.querySelectorAll('button:not(:disabled)')] : [button];
    controls.forEach(control => { control.disabled = true; });
    const token = getToken();
    try {
        const path = action === 'return' ? 'items/' + itemId + '/return' : 'matches/' + responseId + '/' + action;
        const result = await readApi(path, 'PATCH', action === 'return' ? { match_id: responseId } : undefined);
        if (token !== getToken()) return;
        showToast(reopen ? 'Handoff canceled. The report is open again.' : message);
        if (result.item) refreshOwnedReport(result.item);
        else if (action === 'approve' || reopen) loadOwnedReports();
        await loadClaimActivity();
        if (token !== getToken()) return;
        if (card && currentView === 'activity' && document.activeElement === document.body) {
            const updated = document.querySelector('[data-response-card="' + CSS.escape(card.dataset.responseCard) + '"] h3 a');
            (updated || document.getElementById(heading)).focus();
        }
        if (action === 'approve' || action === 'return' || reopen) {
            fetchItems();
            updateStats();
        }
    } catch (err) {
        if (token !== getToken()) return;
        if (!recoverSignIn(err, () => navigateTo('activity'))) showToast(err.message);
    } finally {
        controls.forEach(control => { control.disabled = false; });
    }
}

// ── Initialize ───────────────────────────────────────────────
function init() {
    localStorage.removeItem('cc_token'); // Clear tokens issued by the previous release.
    if (localStorage.getItem('cc_pref_darkmode') === 'true') document.documentElement.dataset.theme = 'dark';

    history.scrollRestoration = 'manual';
    syncBoardControls();
    configureReportForm();
    setupEventListeners();
    window.addEventListener('popstate', () => renderLocation());
    updateStats();

    const route = readRoute(location.pathname);
    if (route.view === 'main') renderLocation();
    checkAuth().then(() => {
        if (route.view !== 'main' && readRoute(location.pathname).view === route.view) renderLocation();
    });
}

// Capture image errors for both initial results and later pages.
itemsGrid.addEventListener('error', event => {
    const media = event.target.closest('.report-card-media');
    if (!media) return;
    const note = media.closest('.report-card').querySelector('.report-photo-note');
    media.remove();
    note.textContent = 'Image unavailable';
    note.hidden = false;
}, true);

function renderItems(appended = null) {
    const cards = (appended || items)
        .map(renderBoardCard).join('');
    if (appended) itemsGrid.insertAdjacentHTML('beforeend', cards);
    else itemsGrid.innerHTML = cards;
    emptyState.hidden = items.length > 0;
}

async function updateStats() {
    try {
        const { active, returned } = await readApi('items/stats');
        statActive.textContent = active.toLocaleString();
        statReturned.textContent = returned.toLocaleString();
    } catch {
        statActive.textContent = '—';
        statReturned.textContent = '—';
    }
}

// ── Event Listeners ──────────────────────────────────────────
function setupEventListeners() {
    function selectButton(buttons, selected) {
        buttons.forEach(button => {
            const active = button === selected;
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        });
    }

    for (const [dialog, close] of [
        [formPanel, closePanel], [itemDialog, closeItemDialog],
        [authModal, closeAuthModal], [emailDialog, closeEmailDialog],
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

    document.addEventListener('click', event => {
        const nav = event.target.closest('a[data-nav]');
        if (nav && isPlainLinkClick(event)) {
            event.preventDefault();
            navigateTo(nav.dataset.nav);
            return;
        }
        const listing = event.target.closest('a[data-listing-id]');
        if (listing && isPlainLinkClick(event)) {
            event.preventDefault();
            openListing(listing.dataset.listingId);
            return;
        }
        const responseButton = event.target.closest('[data-response-action]');
        if (responseButton) updateHandoff(responseButton);
        const reportButton = event.target.closest('[data-report-action]');
        if (reportButton) manageReport(reportButton);
        if (event.target.closest('[data-open-report]')) openPanel();
        if (event.target.closest('[data-retry-claims]')) loadClaimActivity(true);
    });

    tabBtns.forEach(button => button.addEventListener('click', () => {
        selectButton(tabBtns, button);
        updateBoardFilters({ type: button.dataset.tab });
    }));
    categoryFilter.addEventListener('change', () => updateBoardFilters({ category: categoryFilter.value }));
    statusFilter.addEventListener('change', () => updateBoardFilters({ status: statusFilter.value }));
    searchInput.addEventListener('input', () => updateBoardFilters({ q: searchInput.value }, true));
    document.getElementById('boardSearchForm').addEventListener('submit', event => {
        event.preventDefault();
        updateBoardFilters({ q: searchInput.value });
    });
    locationFilter.addEventListener('input', () => updateBoardFilters({ location: locationFilter.value }, true));
    advancedFiltersBtn.addEventListener('click', () => setAdvancedFilters(advancedFilters.hidden));
    document.getElementById('clearFiltersBtn').addEventListener('click', () => {
        filters = { ...defaultFilters };
        setAdvancedFilters(false);
        syncBoardControls();
        updateBoardFilters({});
        searchInput.focus();
    });
    document.getElementById('loadMoreBtn').addEventListener('click', () => {
        if (hasMore && !listRequest) fetchItems(true);
    });
    document.getElementById('retryItemsBtn').addEventListener('click', () => fetchItems(retryAppend, retryBoardLimit));
    document.getElementById('moreMyReports').addEventListener('click', () => loadOwnedReports(true));
    document.getElementById('retryMyReports').addEventListener('click', event => loadOwnedReports(event.currentTarget.dataset.append === 'true'));
    document.getElementById('darkModeBtn').addEventListener('click', () => {
        const dark = document.documentElement.dataset.theme !== 'dark';
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
        localStorage.setItem('cc_pref_darkmode', String(dark));
        renderProfile();
    });

    reportItemBtn.addEventListener('click', openPanel);
    closePanelBtn.addEventListener('click', closePanel);
    itemImageInput.addEventListener('change', handleImageSelection);
    removeImageBtn.addEventListener('click', clearSelectedImage);
    reportForm.querySelectorAll('input[name="reportType"]').forEach(radio => {
        radio.addEventListener('change', updateReportLabels);
    });

    closeDialogBtn.addEventListener('click', closeItemDialog);
    dialogContent.addEventListener('click', event => {
        if (event.target.closest('[data-dialog-action]')) initiateVerification(dialogItem);
        if (event.target.closest('[data-copy-listing]')) copyListingLink();
        if (event.target.closest('[data-retry-listing]')) loadListing(activeDialogItemId);
    });

    verifyBackBtn.addEventListener('click', () => renderLocation());
    responseForm.addEventListener('submit', submitVerification);
    successDoneBtn.addEventListener('click', () => {
        navigateTo('activity');
        activeVerifyItem = null;
    });

    reportForm.addEventListener('submit', async event => {
        event.preventDefault();
        const edit = editingReport;
        const originalUser = currentUser?.id;
        const resume = () => {
            if (edit && currentUser?.id !== originalUser) {
                closePanel();
                configureReportForm();
                navigateTo('activity');
                return;
            }
            reportForm.requestSubmit();
        };
        if (!requireAuthAction(edit ? 'save this report' : 'submit a report', resume)) return;

        const submitBtn = reportForm.querySelector('.submit-btn');
        if (submitBtn.disabled) return;
        const label = submitBtn.textContent;
        reportError.hidden = true;
        reportForm.querySelectorAll('[aria-describedby="reportError"]').forEach(field => {
            field.removeAttribute('aria-describedby');
            field.removeAttribute('aria-invalid');
        });
        if (edit) document.getElementById('verificationAnswer').setAttribute('aria-describedby', 'editAnswerHint');
        submitBtn.disabled = true;
        submitBtn.textContent = edit ? 'Saving…' : 'Submitting…';
        const token = getToken();

        try {
            const formData = new FormData();
            if (!edit) formData.append('type', reportForm.querySelector('input[name="reportType"]:checked').value);
            for (const [key, id] of Object.entries({
                title: 'itemName', category: 'itemCategory', date_reported: 'itemDate', location: 'itemLocation',
                description: 'itemDesc', contact_info: 'contactInfo', verification_question: 'verificationQuestion',
                secret_answer: 'verificationAnswer',
            })) {
                const field = document.getElementById(id);
                if (!field.disabled) formData.append(key, field.value);
            }
            if (removeExistingPhoto) formData.append('remove_image', 'true');
            if (selectedImageFile) formData.append('image', selectedImageFile);

            const saved = await saveItem(formData, edit?.id);
            if (token !== getToken() || edit !== editingReport) return;

            closePanel();
            configureReportForm();
            if (edit) {
                const focusAfterEdit = document.querySelector(`[data-report-action="edit"][data-report-id="${CSS.escape(saved.id)}"]`);
                refreshOwnedReport(saved);
                if (focusAfterEdit && currentView === 'activity') {
                    document.querySelector(`[data-report-action="edit"][data-report-id="${CSS.escape(saved.id)}"]`)?.focus({ preventScroll: true });
                }
                showToast('Report updated.');
                fetchItems(false, Math.max(items.length, PAGE_SIZE));
            } else {
                showToast('Report posted.');
                if (currentView === 'activity') loadOwnedReports();
                else {
                    filters = { ...defaultFilters };
                    if (readRoute(location.pathname).view === 'main') history.replaceState({}, '', boardPath(filters));
                    syncBoardControls();
                    fetchItems();
                }
                openListing(saved.id);
            }
            updateStats();
        } catch (err) {
            if (token !== getToken() || edit !== editingReport) return;
            if (recoverSignIn(err, resume)) return;
            reportError.textContent = err instanceof TypeError
                ? 'Could not reach FoundIt. Your report is still here. Try again.'
                : err.message || 'Could not save the report. Try again.';
            reportError.hidden = false;
            const field = document.getElementById(err.field === 'reportType' ? 'typeLost' : err.field);
            if (field && reportForm.contains(field)) {
                field.setAttribute('aria-invalid', 'true');
                field.setAttribute('aria-describedby', 'reportError');
                field.focus();
            }
        } finally {
            submitBtn.disabled = false;
            submitBtn.textContent = edit !== editingReport ? 'Submit report' : label;
        }
    });

    // Auth Modal Events
    closeAuthBtn.addEventListener('click', () => closeAuthModal());
    verifyEmailBtn.addEventListener('click', openEmailDialog);
    document.getElementById('closeEmailDialogBtn').addEventListener('click', closeEmailDialog);
    const sendCodeBtn = document.getElementById('sendEmailCodeBtn');
    sendCodeBtn.addEventListener('click', async () => {
        sendCodeBtn.disabled = true;
        emailVerificationError.hidden = true;
        emailVerificationStatus.textContent = 'Sending code…';
        try {
            await readApi('auth/verification/send', 'POST');
            emailVerificationStatus.textContent = 'Code sent. Check your inbox.';
            if (emailDialog.open) document.getElementById('emailCode').focus();
        } catch (err) {
            emailVerificationStatus.textContent = '';
            emailVerificationError.textContent = err.message;
            emailVerificationError.hidden = false;
        } finally {
            sendCodeBtn.disabled = false;
        }
    });
    emailVerificationForm.addEventListener('submit', async event => {
        event.preventDefault();
        const submit = emailVerificationForm.querySelector('[type="submit"]');
        submit.disabled = true;
        emailVerificationError.hidden = true;
        const token = getToken();
        try {
            const user = await readApi('auth/verification/confirm', 'POST', {
                code: document.getElementById('emailCode').value,
            });
            if (token !== getToken()) return;
            currentUser = user;
            closeEmailDialog();
            renderProfile();
            document.getElementById('editProfileBtn').focus();
            showToast('Email verified for response notifications');
        } catch (err) {
            emailVerificationError.textContent = err.message;
            emailVerificationError.hidden = false;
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
            loginError.hidden = true;
            registerError.hidden = true;
        });
    });

    let signingIn = false;
    async function submitAuth(button, error, label, path, body) {
        if (signingIn) return;
        signingIn = true;
        loginError.hidden = true;
        registerError.hidden = true;
        guestLoginError.hidden = true;
        const originalLabel = button.textContent;
        button.disabled = true;
        button.textContent = label;

        try {
            const data = await readApi(path, 'POST', body);
            if (authModal.open) completeSignIn(data);
        } catch (err) {
            error.textContent = err instanceof TypeError ? 'Could not reach FoundIt. Try again.' : err.message;
            error.hidden = false;
        } finally {
            signingIn = false;
            button.disabled = false;
            button.textContent = originalLabel;
        }
    }

    const guestLoginBtn = document.getElementById('guestLoginBtn');
    guestLoginBtn.addEventListener('click', () => {
        submitAuth(guestLoginBtn, guestLoginError, 'Starting guest session…', 'auth/guest');
    });

    loginForm.addEventListener('submit', event => {
        event.preventDefault();
        submitAuth(loginForm.querySelector('.submit-btn'), loginError, 'Signing in…', 'auth/login', {
            email: document.getElementById('loginEmail').value,
            password: document.getElementById('loginPassword').value,
        });
    });

    registerForm.addEventListener('submit', event => {
        event.preventDefault();
        submitAuth(registerForm.querySelector('.submit-btn'), registerError, 'Creating account…', 'auth/register', {
            name: document.getElementById('registerName').value,
            email: document.getElementById('registerEmail').value,
            password: document.getElementById('registerPassword').value,
        });
    });

    // Sign in button (initial)
    signInBtn.addEventListener('click', openAuthModal);

}

// ── Image Handling ───────────────────────────────────────────
function handleImageSelection(event) {
    const file = event.target.files[0];
    if (!file) return;
    if ((file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
        || file.size > 5 * 1024 * 1024) {
        itemImageInput.value = '';
        reportError.textContent = 'Choose a JPEG, PNG, or WebP photo no larger than 5 MB.';
        reportError.hidden = false;
        return;
    }

    reportError.hidden = true;
    removeExistingPhoto = false;
    selectedImageFile = file;
    const reader = new FileReader();
    reader.addEventListener('load', () => {
        if (selectedImageFile !== file) return;
        imagePreviewImg.src = reader.result;
        imagePreview.hidden = false;
    });
    reader.readAsDataURL(file);
}

function resetSelectedImage() {
    selectedImageFile = null;
    itemImageInput.value = '';
    const original = !removeExistingPhoto && editingReport?.image_url;
    if (original) imagePreviewImg.src = original;
    else imagePreviewImg.removeAttribute('src');
    imagePreview.hidden = !original;
}

function clearSelectedImage() {
    removeExistingPhoto = Boolean(editingReport?.image_url);
    resetSelectedImage();
    if (formPanel.open) itemImageInput.focus({ preventScroll: true });
}

// ── Item Dialog ──────────────────────────────────────────────
function renderListing(item) {
    dialogItem = item;
    document.title = `${item.name} · FoundIt`;
    const ownReport = currentUser && currentUser.id === item.reportedBy;
    const available = item.status === 'active';
    const canRespond = available && !ownReport && item.reportedBy;
    const showSuggestions = ownReport && item.type === 'lost' && available;
    const action = getDialogAction(item);
    const dateStr = formatItemDate(item.date, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    });
    const photo = item.image || item.referenceImage;
    const dialogMedia = photo
        ? `<div class="dialog-photo"><img src="${escapeHtml(photo)}" alt="${escapeHtml(item.name)}"></div>`
        : `<div class="dialog-icon">${categoryIcons[item.category] || categoryIcons['other']}</div>`;

    dialogContent.innerHTML = `
        <div class="dialog-hero ${item.type}">
            ${dialogMedia}
            <div>
                <span class="item-status ${item.type}">${escapeHtml(item.type)} item</span>
                <h2 id="dialogTitle">${escapeHtml(item.name)}</h2>
                <p>${escapeHtml(item.description)}</p>
                ${item.referenceImage ? '<p class="report-photo-note">Reference image</p>' : ''}
            </div>
        </div>
        <div class="dialog-details">
            <div>
                <span>Category</span>
                <strong>${escapeHtml(categoryLabels[item.category] || item.category)}</strong>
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
                <strong class="status-label">${escapeHtml(reportStatusLabel(item.status))}</strong>
            </div>
        </div>
        <div class="listing-share">
            <button class="board-secondary" type="button" data-copy-listing>Copy listing link</button>
            <span id="listingShareStatus" role="status"></span>
            <input id="listingShareUrl" type="url" aria-label="Listing link" readonly hidden>
        </div>
        ${canRespond ? `<div class="dialog-action-box">
            <p>${action.note}</p>
            <button type="button" class="submit-btn dialog-action-btn" data-dialog-action="claim">
                ${action.label}
            </button>
        </div>` : ''}
        ${available && !item.reportedBy ? '<p class="activity-status">This report has no reporter available to review responses.</p>' : ''}
        ${ownReport && item.status === 'claimed' ? `<div class="dialog-action-box">
            <p>Confirm the return after the handoff.</p>
            <a href="/activity" data-nav="activity" class="board-primary">Manage handoff</a>
        </div>` : ''}
        ${showSuggestions ? `<section class="dialog-action-box dialog-suggestions">
            <h3>Suggested matches</h3>
            <div class="notification-list" id="suggestedMatches" aria-live="polite">Looking for found items…</div>
        </section>` : ''}
    `;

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
            const link = document.createElement('a');
            link.className = 'board-secondary';
            link.href = listingPath(suggestion.id);
            link.dataset.listingId = suggestion.id;
            const title = document.createElement('strong');
            title.textContent = suggestion.title;
            const context = document.createElement('span');
            context.textContent = `${suggestion.location} · ${formatItemDate(suggestion.date_reported)}`;
            link.append(title, context);
            if (suggestion.match_reasons?.length) {
                const reasons = document.createElement('small');
                reasons.textContent = suggestion.match_reasons.join(' · ');
                link.append(reasons);
            }
            return link;
        }));
    } catch (_) {
        if (list.isConnected) list.textContent = 'Could not load suggested matches.';
    }
}

async function loadListing(id) {
    if (!id) return;
    listingRequest?.abort();
    const request = new AbortController();
    listingRequest = request;
    activeDialogItemId = id;
    dialogItem = null;
    dialogContent.innerHTML = '<div class="listing-message"><h2 id="dialogTitle">Item report</h2><p role="status">Loading the report…</p></div>';
    openDialog(itemDialog, closeDialogBtn);
    try {
        const response = await fetch(`${API_BASE}/api/items/${encodeURIComponent(id)}`, { signal: request.signal });
        const item = await readResponse(response, 'Could not load the report.');
        if (listingRequest !== request || request.signal.aborted) return;
        renderListing(mapItem(item));
    } catch (err) {
        if (listingRequest !== request || request.signal.aborted) return;
        dialogContent.innerHTML = err.status === 404
            ? '<div class="listing-message"><h2 id="dialogTitle">Report not found</h2><p>This link may be out of date.</p></div>'
            : '<div class="listing-message"><h2 id="dialogTitle">Could not load the report</h2><button class="board-secondary" type="button" data-retry-listing>Try again</button></div>';
    } finally {
        if (listingRequest === request) listingRequest = null;
    }
}

async function copyListingLink() {
    const item = dialogItem;
    if (!item) return;
    const url = new URL(listingPath(item.id), location.origin).href;
    const status = document.getElementById('listingShareStatus');
    try {
        await navigator.clipboard.writeText(url);
        if (dialogItem === item) status.textContent = 'Link copied.';
    } catch {
        if (dialogItem !== item) return;
        const input = document.getElementById('listingShareUrl');
        input.value = url;
        input.hidden = false;
        input.focus();
        input.select();
        status.textContent = 'Copy the selected link.';
    }
}

function hideItemDialog() {
    listingRequest?.abort();
    listingRequest = null;
    activeDialogItemId = null;
    dialogItem = null;
    closeDialog(itemDialog);
    dialogContent.replaceChildren();
}

function closeItemDialog() {
    hideItemDialog();
    if (readRoute(location.pathname).view !== 'listing') return;
    if (history.state?.listingOpenedHere) {
        history.back();
    } else {
        history.replaceState({}, '', boardPath(filters));
        renderLocation(true);
    }
}

function rememberLocation() {
    if (!['main', 'activity', 'profile'].includes(readRoute(location.pathname).view)) return;
    const focusedListing = document.activeElement?.closest('[data-listing-id]');
    history.replaceState({
        ...history.state,
        scroll: window.scrollY,
        boardCount: items.length,
        focusItem: focusedListing?.dataset.listingId,
    }, '', location.href);
}

function navigateTo(view) {
    if (view !== 'main' && !requireAuthAction(view === 'activity' ? 'view your activity' : 'view your profile', () => navigateTo(view))) {
        return;
    }
    const path = view === 'main' ? boardPath(filters) : `/${view}`;
    if (location.pathname + location.search !== path) {
        rememberLocation();
        history.pushState({}, '', path);
    }
    renderLocation(true);
}

function openListing(id) {
    const path = listingPath(id);
    if (location.pathname !== path) {
        rememberLocation();
        history.pushState({ listingOpenedHere: true, backdrop: currentView === 'activity' ? 'activity' : 'main' }, '', path);
    }
    renderLocation();
}

async function renderLocation(focusHeading = false) {
    const request = ++currentRoute;
    const { view, itemId } = readRoute(location.pathname);
    const state = history.state || {};
    if (view === 'listing') {
        const backdrop = state.backdrop === 'activity' && currentUser ? 'activity' : 'main';
        if (currentView !== backdrop) {
            showView(backdrop);
            if (backdrop === 'activity') enterActivity();
        }
        if (backdrop === 'main' && loadedBoardPath === null && !listRequest) fetchItems();
        loadListing(itemId);
        return;
    }

    hideItemDialog();
    if (view !== 'main' && !currentUser) {
        showView('main');
        if (!listRequest && loadedBoardPath === null) fetchItems();
        requireAuthAction(view === 'activity' ? 'view your activity' : 'view your profile', () => renderLocation(true));
        return;
    }

    const returningToSameView = currentView === view;
    showView(view);
    if (view === 'main') {
        filters = readBoardFilters(location.search);
        syncBoardControls();
        const path = boardPath(filters);
        if (loadedBoardPath !== path) {
            const desiredCount = Math.max(state.boardCount || 0, PAGE_SIZE);
            let loaded = await fetchItems(false, desiredCount);
            while (loaded && request === currentRoute && hasMore && nextBoardOffset < desiredCount) {
                loaded = await fetchItems(true, desiredCount - nextBoardOffset);
            }
        }
    } else if (view === 'activity' && (!returningToSameView || !ownedReports.length)) {
        enterActivity();
    }

    if (request !== currentRoute) return;
    window.scrollTo({ top: state.scroll || 0, behavior: 'instant' });
    const previouslyFocused = state.focusItem && document.querySelector(
        '.active-view [data-listing-id="' + CSS.escape(state.focusItem) + '"]',
    );
    if (previouslyFocused) previouslyFocused.focus({ preventScroll: true });
    else if (focusHeading) document.querySelector('.active-view h1')?.focus({ preventScroll: true });
}

function showView(viewName) {
    const views = {
        main: mainView,
        profile: profileView,
        activity: activityView,
        verification: verificationView,
        success: successView,
    };
    document.title = viewName === 'activity' ? 'My Activity · FoundIt'
        : viewName === 'profile' ? 'Profile · FoundIt' : 'FoundIt - Campus lost & found';
    currentView = viewName;
    for (const [name, element] of Object.entries(views)) {
        element.classList.toggle('active-view', name === viewName);
    }
    for (const link of document.querySelectorAll('.nav-link[data-nav]')) {
        const selected = link.dataset.nav === viewName;
        link.classList.toggle('active', selected);
        if (selected) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    }
    if (viewName === 'profile') renderProfile();
    if (viewName === 'success') document.getElementById('guestResponseHint').hidden = !currentUser?.is_guest;
    if (viewName === 'verification' || viewName === 'success') {
        window.scrollTo({ top: 0, behavior: 'instant' });
        views[viewName].querySelector('h1').focus({ preventScroll: true });
    }
}

function initiateVerification(item) {
    if (!item) return;
    const isClaim = item.type === 'found';
    if (!requireAuthAction(isClaim ? 'claim this item' : 'respond to this report', () => initiateVerification(item))) return;

    activeVerifyItem = item;
    responseForm.reset();
    document.getElementById('responseTitle').textContent = isClaim ? 'Claim this item' : 'Respond to a lost report';
    document.getElementById('verifyItemName').textContent = item.name;
    document.getElementById('verifyItemLocation').textContent = item.location;
    document.getElementById('verifyQuestionText').textContent = item.question || 'Describe a distinguishing feature of the item.';
    document.getElementById('claimFields').hidden = !isClaim;
    verifyAnswerInput.disabled = !isClaim;
    verifyAnswerInput.required = isClaim;
    const finderFields = document.getElementById('finderFields');
    finderFields.hidden = isClaim;
    finderFields.disabled = isClaim;
    document.getElementById('responseContact').required = !isClaim;
    document.getElementById('responseContactLabel').textContent = isClaim
        ? 'Contact for the handoff (optional)' : 'How can the reporter reach you?';
    verifyErrorMsg.hidden = true;
    submitVerifyBtn.textContent = isClaim ? 'Send claim for review' : 'Send finder response';

    hideItemDialog();
    showView('verification');
}

async function submitVerification(event) {
    event?.preventDefault();
    const item = activeVerifyItem;
    if (!item || submitVerifyBtn.disabled || !requireAuthAction('send this response', submitVerification)) return;
    const isClaim = item.type === 'found';
    const contact = document.getElementById('responseContact').value.trim();
    const body = isClaim ? { answer: verifyAnswerInput.value.trim(), contact }
        : { note: document.getElementById('finderNote').value.trim(), contact };
    const label = submitVerifyBtn.textContent;
    submitVerifyBtn.disabled = true;
    submitVerifyBtn.textContent = 'Sending…';
    verifyErrorMsg.hidden = true;
    const token = getToken();

    try {
        await readApi('items/' + encodeURIComponent(item.id) + (isClaim ? '/claim' : '/respond'), 'PATCH', body);
        if (token !== getToken()) return;
        loadClaimActivity();
        if (currentView !== 'verification' || activeVerifyItem !== item) return;
        responseForm.reset();
        showView('success');
    } catch (err) {
        if (token !== getToken() || activeVerifyItem !== item || currentView !== 'verification') return;
        if (recoverSignIn(err, submitVerification)) return;
        verifyErrorMsg.textContent = err.message;
        verifyErrorMsg.hidden = false;
    } finally {
        submitVerifyBtn.disabled = false;
        submitVerifyBtn.textContent = label;
    }
}



// ── Panel ────────────────────────────────────────────────────
function updateReportLabels() {
    const isLost = !document.getElementById('typeFound').checked;
    document.getElementById('itemLocationLabel').textContent = isLost ? 'Where did you lose it?' : 'Where did you find it?';
    document.getElementById('itemDateLabel').textContent = isLost ? 'Date lost' : 'Date found';
    document.getElementById('verificationGroup').hidden = isLost;
    const question = document.getElementById('verificationQuestion');
    const answer = document.getElementById('verificationAnswer');
    question.disabled = isLost;
    question.required = !isLost;
    answer.disabled = isLost;
    answer.required = !isLost && !editingReport;
}

function configureReportForm(item = null) {
    reportForm.reset();
    editingReport = item;
    removeExistingPhoto = false;
    resetSelectedImage();
    reportError.hidden = true;
    reportForm.querySelectorAll('[aria-describedby="reportError"]').forEach(field => {
        field.removeAttribute('aria-describedby');
        field.removeAttribute('aria-invalid');
    });

    document.getElementById('reportTitle').textContent = item ? 'Edit report' : 'Report an item';
    reportForm.querySelector('.submit-btn').textContent = item ? 'Save changes' : 'Submit report';
    document.getElementById('editAnswerHint').hidden = !item;
    const answer = document.getElementById('verificationAnswer');
    if (item) answer.setAttribute('aria-describedby', 'editAnswerHint');
    else answer.removeAttribute('aria-describedby');

    for (const radio of reportForm.querySelectorAll('input[name="reportType"]')) {
        radio.disabled = Boolean(item);
        radio.checked = radio.value === (item?.type || 'lost');
    }

    if (item) {
        const fields = {
            itemName: item.title,
            itemCategory: item.category,
            itemDate: item.date_reported?.slice(0, 10),
            itemDesc: item.description,
            itemLocation: item.location,
            contactInfo: item.contact_info,
            verificationQuestion: item.verification_question,
        };
        for (const [id, value] of Object.entries(fields)) document.getElementById(id).value = value || '';
    }
    updateReportLabels();
}

function openEditPanel(item) {
    const submit = reportForm.querySelector('.submit-btn');
    if (submit.disabled) return;
    configureReportForm(item);
    openDialog(formPanel, document.getElementById('itemName'));
}

function openPanel() {
    if (!requireAuthAction('report an item', openPanel)) return;
    if (reportForm.querySelector('.submit-btn').disabled) return;
    if (editingReport) configureReportForm();
    openDialog(formPanel, document.getElementById('itemName'));
}

function closePanel() {
    closeDialog(formPanel);
}

init();
