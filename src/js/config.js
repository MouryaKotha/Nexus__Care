// src/js/config.js

window.API_BASE_URL = (() => {
    if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
        return window.location.port === '5005' ? '' : 'http://localhost:5005';
    }
    if (window.location.protocol === 'file:') {
        return 'http://localhost:5005';
    }
    return ''; // Production relative paths
})();

export const getApiUrl = (path) => {
    const base = window.API_BASE_URL || '';
    return `${base}${path.startsWith('/') ? path : '/' + path}`;
};
