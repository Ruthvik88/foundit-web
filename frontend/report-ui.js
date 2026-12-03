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

export function reportStatusLabel(status) {
    return status === 'claimed' ? 'In handoff' : status;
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

// Only the original unowned demo records in seed.sql get illustrative photos.
const seedReferences = new Map([
    ['MacBook Pro Charger', ['Library 3rd Floor, near windows', 'charger']],
    ['Black North Face Beanie', ['Student Union Cafeteria', 'beanie']],
    ['Hydro Flask 32oz', ['Science Building Room 104', 'bottle']],
    ['Dorm Keys with Lanyard', ['Main Quad', 'keys']],
    ['Sony WH-1000XM4 Headphones', ['Gym Weight Room', 'headphones']],
    ['Silver Casio Watch', ['Art Studio B', 'watch']],
]);

export function seedReferenceImage(report) {
    if (report.image_url || report.reported_by !== null) return null;
    const reference = seedReferences.get(report.title);
    return reference && report.location === reference[0] ? `/assets/references/${reference[1]}.webp` : null;
}

export function renderBoardCard(item) {
    const url = item.image || item.referenceImage;
    const photoNote = item.referenceImage ? 'Reference image' : 'No photo provided';
    return `
        <a class="report-card item-card" href="${listingPath(item.id)}" data-listing-id="${escapeHtml(item.id)}" data-report-type="${escapeHtml(item.type)}">
            ${url ? `<div class="report-card-media"><img src="${escapeHtml(url)}" alt="" width="160" height="160" loading="lazy" decoding="async"></div>` : ''}
            <div class="report-card-body">
                <div class="report-card-badges">
                    ${reportBadge(item.type)}
                    <span class="report-state">${escapeHtml(reportStatusLabel(item.status))}</span>
                </div>
                <h3>${escapeHtml(item.name)}</h3>
                <p class="report-card-location">${escapeHtml(item.location)}</p>
                <p class="report-card-date">${formatItemDate(item.date)}</p>
                <p class="report-photo-note"${item.image ? ' hidden' : ''}>${photoNote}</p>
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
                <div class="report-card-badges">${reportBadge(item.type)}<span class="report-state">${escapeHtml(reportStatusLabel(status))}</span></div>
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

function handoffContact(contact) {
    const text = escapeHtml(contact);
    if (!/^[^\s@?,;&]+@[^\s@?,;&]+\.[^\s@?,;&]+$/.test(contact)) return text;
    const address = encodeURIComponent(contact).replace('%40', '@');
    return `<a href="mailto:${escapeHtml(address)}">${text}</a>`;
}

export function renderClaims(list, claims, incoming) {
    if (!claims.length) {
        list.textContent = incoming ? 'No responses to your reports yet.' : 'You haven’t sent any responses yet.';
        return;
    }
    const labels = {
        pending: 'Awaiting review', approved: 'Handoff approved', returned: 'Returned',
        rejected: 'Declined', withdrawn: 'Withdrawn',
    };
    list.innerHTML = claims.map(claim => {
        const state = claim.match_state;
        const contact = incoming ? claim.responder_contact : claim.contact_info;
        const approved = state === 'approved';
        const pending = state === 'pending';
        const canApprove = pending && incoming && claim.available && claim.proof_current;
        const matchId = escapeHtml(claim.match_id);
        const itemId = escapeHtml(claim.id);
        const kind = claim.kind === 'sighting' || claim.type === 'lost' ? 'Finder response' : 'Ownership claim';
        const action = (name, label, reopen = false) => `<button class="board-secondary" type="button"
            data-response-action="${name}" data-response-id="${matchId}" data-response-item="${itemId}"
            ${reopen ? 'data-reopen' : ''} aria-label="${label} for ${escapeHtml(claim.title)}">${label}</button>`;
        return `
            <article class="activity-row activity-claim" data-response-card="${matchId}">
                <div class="activity-row-details">
                    <div class="report-card-badges"><span class="report-state">${labels[state] || 'Unavailable'}</span><span>${kind}</span></div>
                    <h3><a href="${listingPath(claim.id)}" data-listing-id="${itemId}">${escapeHtml(claim.title)}</a></h3>
                    ${incoming && claim.claimed_by_name ? `<p>From ${escapeHtml(claim.claimed_by_name)}</p>` : ''}
                    ${claim.note ? `<p class="response-note">${escapeHtml(claim.note)}</p>` : ''}
                    ${pending && !claim.available ? `<p>${claim.status === 'claimed' ? 'Another handoff is in progress.' : 'The report is currently unavailable.'}</p>` : ''}
                    ${pending && incoming && !claim.proof_current ? '<p>The verification answer changed. Decline this claim so the claimant can try again.</p>' : ''}
                    ${approved && contact ? `<p class="response-contact"><strong>Contact</strong> ${handoffContact(contact)}</p>` : ''}
                    ${approved && !contact && incoming ? '<p>The other person can reach you using the contact details on your report.</p>' : ''}
                    ${approved ? '<p class="response-handoff-note">Meet at a staffed campus desk or another public place. Confirm the return after the handoff.</p>' : ''}
                    ${claim.moderation_note ? `<p>${escapeHtml(claim.moderation_note)}</p>` : ''}
                </div>
                <div class="activity-row-actions">
                    ${canApprove ? action('approve', 'Approve handoff') : ''}
                    ${pending && incoming ? action('decline', 'Decline') : ''}
                    ${pending && !incoming ? action('withdraw', 'Withdraw') : ''}
                    ${approved && incoming ? action('return', 'Mark as returned') + action('decline', 'Cancel handoff', true) : ''}
                    ${approved && !incoming ? action('withdraw', 'Cancel handoff', true) : ''}
                </div>
            </article>`;
    }).join('');
}
