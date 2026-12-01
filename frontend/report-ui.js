import { listingPath } from './board-navigation.js';

export function escapeHtml(value = '') {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
}

export function formatItemDate(date, options = { month: 'short', day: 'numeric' }) {
    const value = new Date((date || '').slice(0, 10) + 'T00:00:00Z');
    return Number.isFinite(value.getTime())
        ? value.toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })
        : 'Date unavailable';
}

export function reportStatus(item) {
    if (item.status !== 'active') return item.status;
    return Date.parse(item.expires_at) > Date.now() ? 'active' : 'expired';
}

export const categoryLabels = {
    electronics: 'Electronics',
    clothing: 'Clothing',
    accessories: 'Accessories',
    keys: 'Keys & IDs',
    other: 'Other',
};

export function canManageReport(status) {
    return ['active', 'closed', 'expired'].includes(status);
}

function reportBadge(type) {
    return type === 'found'
        ? '<span class="report-badge report-badge-found">Found</span>'
        : '<span class="report-badge report-badge-lost">Lost</span>';
}

export function renderBoardCard(item, fallbackIcon) {
    const image = item.image
        ? `<img src="${escapeHtml(item.image)}" alt="" width="88" height="88" loading="lazy" decoding="async">`
        : fallbackIcon;
    return `
        <a class="report-card item-card" href="${listingPath(item.id)}" data-listing-id="${escapeHtml(item.id)}">
            <div class="report-card-media" aria-hidden="true">${image}</div>
            <div class="report-card-body">
                <div class="report-card-badges">
                    ${reportBadge(item.type)}
                    <span class="report-state">${escapeHtml(item.status)}</span>
                </div>
                <h3>${escapeHtml(item.name)}</h3>
                <p class="report-card-location">${escapeHtml(item.location)}</p>
                <p class="report-card-date">${formatItemDate(item.date)}</p>
            </div>
        </a>`;
}

export function renderOwnedReport(item) {
    const status = reportStatus(item);
    const id = escapeHtml(item.id);
    const timing = status === 'active' ? `Expires ${formatItemDate(item.expires_at)}`
        : status === 'returned' && item.returned_at ? `Returned ${formatItemDate(item.returned_at)}`
            : status === 'claimed' ? 'Ready for handoff' : '';
    return `
        <article class="activity-row report-management-row">
            <div class="activity-row-details">
                <div class="report-card-badges">${reportBadge(item.type)}<span class="report-state">${escapeHtml(status)}</span></div>
                <h3><a href="${listingPath(item.id)}" data-listing-id="${id}">${escapeHtml(item.title)}</a></h3>
                <p>${escapeHtml(item.location)} · ${formatItemDate(item.date_reported)}</p>
                ${timing ? `<p class="activity-status">${timing}</p>` : ''}
            </div>
            <div class="activity-row-actions">
                ${canManageReport(status) ? `
                    <button class="board-secondary" type="button" data-report-action="edit" data-report-id="${id}" aria-label="Edit ${escapeHtml(item.title)}">Edit</button>
                    <button class="board-secondary" type="button" data-report-action="renew" data-report-id="${id}" aria-label="Renew ${escapeHtml(item.title)}">Renew</button>
                    ${status === 'active' ? `<button class="board-text-button" type="button" data-report-action="close" data-report-id="${id}" aria-label="Close ${escapeHtml(item.title)}">Close</button>` : ''}
                ` : ''}
            </div>
        </article>`;
}

export function renderClaims(list, claims, incoming) {
    if (!claims.length) {
        list.textContent = incoming ? 'No claims on your reports yet.' : 'You haven’t claimed any items yet.';
        return;
    }
    list.innerHTML = claims.map(claim => {
        const pending = claim.status === 'claimed';
        const contact = incoming ? claim.claimed_by_email : claim.contact_info;
        const status = pending ? 'Ready for handoff' : claim.status === 'returned' ? 'Returned' : 'Closed';
        const name = incoming ? claim.claimed_by_name : claim.contact_name;
        const note = incoming && !contact
            ? 'The claimant can reach you using the contact details on your report.'
            : `Arrange the handoff${name ? ` with ${escapeHtml(name)}` : ''}.`;
        return `
            <article class="activity-row activity-claim">
                <div class="activity-row-details">
                    <span class="report-state">${status}</span>
                    <h3><a href="${listingPath(claim.id)}" data-listing-id="${escapeHtml(claim.id)}">${escapeHtml(claim.title)}</a></h3>
                    ${pending ? `<p>${note}</p>` : ''}
                    ${pending && contact ? `<p>Contact: ${escapeHtml(contact)}</p>` : ''}
                </div>
                ${pending && incoming ? `<button class="board-secondary" type="button" data-return-item="${escapeHtml(claim.id)}">Mark as returned</button>` : ''}
            </article>`;
    }).join('');
}
