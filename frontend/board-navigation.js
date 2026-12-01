export const defaultFilters = {
    type: 'all',
    category: 'all',
    status: 'active',
    q: '',
    location: '',
};

const options = {
    type: ['all', 'lost', 'found'],
    category: ['all', 'electronics', 'clothing', 'accessories', 'keys', 'other'],
    status: ['active', 'all', 'claimed', 'returned', 'closed', 'expired'],
};

export function readBoardFilters(search) {
    const params = new URLSearchParams(search);
    const filters = { ...defaultFilters };
    for (const [name, allowed] of Object.entries(options)) {
        const value = params.get(name);
        if (allowed.includes(value)) filters[name] = value;
    }
    filters.q = (params.get('q') || '').trim().slice(0, 200);
    filters.location = (params.get('location') || '').trim().slice(0, 200);
    return filters;
}

export function boardPath(filters) {
    const params = new URLSearchParams();
    for (const [name, fallback] of Object.entries(defaultFilters)) {
        const value = filters[name].trim();
        if (value !== fallback) params.set(name, value);
    }
    return params.size ? `/?${params}` : '/';
}

export function listingPath(id) {
    return `/items/${encodeURIComponent(id)}`;
}

export function readRoute(pathname) {
    const path = pathname.replace(/\/+$/, '') || '/';
    const listing = path.match(/^\/items\/([^/]+)$/);
    if (listing) return { view: 'listing', itemId: listing[1] };
    if (path === '/activity') return { view: 'activity' };
    if (path === '/profile') return { view: 'profile' };
    return { view: 'main' };
}

export function isPlainLinkClick(event) {
    return event.button === 0 && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey;
}
