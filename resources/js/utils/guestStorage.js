export function readGuestData(key, fallback) {
    try {
        const value = JSON.parse(sessionStorage.getItem(key));
        if (Array.isArray(fallback)) return Array.isArray(value) ? value.filter(id => Number.isInteger(id) && id > 0) : fallback;
        if (!value || typeof value !== 'object' || Array.isArray(value)) return fallback;
        return Object.fromEntries(Object.entries(value).filter(([id, quantity]) => /^\d+$/.test(id) && Number.isInteger(quantity) && quantity > 0 && quantity <= 100));
    } catch {
        return fallback;
    }
}
