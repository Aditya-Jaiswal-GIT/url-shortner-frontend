// Configuration
const API_BASE_URL = 'https://url-shortner-eab08e19.fastapicloud.dev';

// State Management
let state = {
    urls: [],
    theme: localStorage.getItem('theme') || 'dark',
    activeQRUrl: null
};

// DOM Elements
const elements = {
    html: document.documentElement,
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    shortenForm: document.getElementById('shorten-form'),
    originalUrlInput: document.getElementById('original-url-input'),
    submitBtn: document.getElementById('submit-btn'),
    linksTbody: document.getElementById('links-tbody'),
    emptyState: document.getElementById('empty-state'),
    searchInput: document.getElementById('search-input'),
    toastContainer: document.getElementById('toast-container'),

    // Stats Elements
    statTotalLinks: document.getElementById('stat-total-links'),
    statTotalClicks: document.getElementById('stat-total-clicks'),

    // Modal Elements
    qrModal: document.getElementById('qr-modal'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    qrcode: document.getElementById('qrcode'),
    modalOriginalUrl: document.getElementById('modal-original-url'),
    modalShortUrl: document.getElementById('modal-short-url'),
    modalCopyBtn: document.getElementById('modal-copy-btn'),
    modalDownloadQrBtn: document.getElementById('modal-download-qr-btn')
};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    fetchUrls();
    setupEventListeners();
});

// Theme Management
function initTheme() {
    elements.html.setAttribute('data-theme', state.theme);
}

function toggleTheme() {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    elements.html.setAttribute('data-theme', state.theme);
    localStorage.setItem('theme', state.theme);
    showToast(`Switched to ${state.theme} mode!`, 'info');
}

// Event Listeners Setup
function setupEventListeners() {
    elements.themeToggleBtn.addEventListener('click', toggleTheme);
    elements.shortenForm.addEventListener('submit', handleFormSubmit);
    elements.searchInput.addEventListener('input', handleSearch);

    // Modal Events
    elements.modalCloseBtn.addEventListener('click', closeModal);
    elements.modalCopyBtn.addEventListener('click', () => {
        if (state.activeQRUrl) {
            copyToClipboard(state.activeQRUrl);
        }
    });
    elements.modalDownloadQrBtn.addEventListener('click', downloadQRCode);

    // Close modal on clicking backdrop
    elements.qrModal.addEventListener('click', (e) => {
        if (e.target === elements.qrModal) {
            closeModal();
        }
    });

    // Close modal on Escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !elements.qrModal.classList.contains('hidden')) {
            closeModal();
        }
    });
}

// Fetch All URLs
async function fetchUrls() {
    try {
        const response = await fetch(`${API_BASE_URL}/urls`);
        if (!response.ok) throw new Error('Failed to fetch URLs');

        state.urls = await response.json();
        renderUrls();
        updateStats();
    } catch (error) {
        console.error('Error fetching URLs:', error);
        showToast('Could not connect to backend. Please make sure the FastAPI server is running.', 'error');
        renderEmptyState();
    }
}

// Render Table
function renderUrls(filteredUrls = null) {
    const urlsToRender = filteredUrls || state.urls;
    elements.linksTbody.innerHTML = '';

    if (urlsToRender.length === 0) {
        elements.emptyState.classList.remove('hidden');
        return;
    }

    elements.emptyState.classList.add('hidden');

    urlsToRender.forEach(url => {
        const shortUrl = `${API_BASE_URL}/${url.short_code}`;
        const row = document.createElement('tr');
        row.id = `row-${url.short_code}`;

        row.innerHTML = `
            <td>
                <span class="original-url-cell text-truncate" title="${escapeHtml(url.original_url)}">
                    ${escapeHtml(url.original_url)}
                </span>
            </td>
            <td>
                <div class="short-url-cell">
                    <a href="${shortUrl}" target="_blank" rel="noopener noreferrer" class="url-link">
                        ${shortUrl}
                        <i data-lucide="external-link" style="width: 14px; height: 14px;"></i>
                    </a>
                </div>
            </td>
            <td>
                <span class="clicks-badge">
                    <i data-lucide="eye" style="width: 12px; height: 12px;"></i>
                    <span>${url.clicks}</span>
                </span>
            </td>
            <td>
                <div class="actions-cell">
                    <button class="btn btn-secondary btn-sm copy-btn-action" data-url="${shortUrl}">
                        <i data-lucide="copy" class="btn-icon"></i>
                        <span>Copy</span>
                    </button>
                    <button class="btn btn-secondary btn-sm qr-btn-action" data-code="${url.short_code}">
                        <i data-lucide="qr-code" class="btn-icon"></i>
                        <span>QR</span>
                    </button>
                    <button class="btn btn-danger btn-sm delete-btn-action" data-code="${url.short_code}">
                        <i data-lucide="trash-2" class="btn-icon"></i>
                    </button>
                </div>
            </td>
        `;

        elements.linksTbody.appendChild(row);
    });

    // Refresh Lucide Icons
    lucide.createIcons();

    // Bind Row Actions
    bindRowEvents();
}

function renderEmptyState() {
    elements.linksTbody.innerHTML = '';
    elements.emptyState.classList.remove('hidden');
}

// Bind Row Action Buttons
function bindRowEvents() {
    // Copy button
    document.querySelectorAll('.copy-btn-action').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const url = btn.getAttribute('data-url');
            copyToClipboard(url);
        });
    });

    // QR Code button
    document.querySelectorAll('.qr-btn-action').forEach(btn => {
        btn.addEventListener('click', () => {
            const code = btn.getAttribute('data-code');
            openQRModal(code);
        });
    });

    // Delete button
    document.querySelectorAll('.delete-btn-action').forEach(btn => {
        btn.addEventListener('click', () => {
            const code = btn.getAttribute('data-code');
            deleteUrl(code);
        });
    });
}

// Stats Computation
function updateStats() {
    elements.statTotalLinks.textContent = state.urls.length;

    const totalClicks = state.urls.reduce((acc, curr) => acc + (curr.clicks || 0), 0);
    elements.statTotalClicks.textContent = totalClicks;
}

// Form Submission
async function handleFormSubmit(e) {
    e.preventDefault();

    const originalUrl = elements.originalUrlInput.value.trim();
    if (!isValidUrl(originalUrl)) {
        showToast('Please enter a valid URL (including http/https).', 'warning');
        return;
    }

    // Disable submit button and show loading state
    elements.submitBtn.disabled = true;
    elements.submitBtn.innerHTML = '<span>Creating...</span> <div class="skeleton" style="width: 14px; height: 14px; border-radius: 50%;"></div>';

    try {
        const response = await fetch(`${API_BASE_URL}/shorten`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ original_url: originalUrl })
        });

        if (!response.ok) throw new Error('Failed to shorten URL');

        const data = await response.json();
        showToast('Short URL generated successfully!', 'success');
        elements.originalUrlInput.value = '';

        // Refresh local URL list
        await fetchUrls();
    } catch (error) {
        console.error('Error generating short link:', error);
        showToast('Failed to create short URL. Please try again.', 'error');
    } finally {
        // Reset submit button
        elements.submitBtn.disabled = false;
        elements.submitBtn.innerHTML = '<span>Shorten Link</span> <i data-lucide="arrow-right"></i>';
        lucide.createIcons();
    }
}

// Delete URL
async function deleteUrl(code) {
    if (!confirm('Are you sure you want to delete this link?')) return;

    try {
        const response = await fetch(`${API_BASE_URL}/delete/${code}`, {
            method: 'DELETE'
        });

        if (!response.ok) throw new Error('Failed to delete URL');

        // Trigger row exit animation
        const row = document.getElementById(`row-${code}`);
        if (row) {
            row.classList.add('fade-out-row');
            // Wait for transition to complete before removing from DOM
            setTimeout(() => {
                state.urls = state.urls.filter(url => url.short_code !== code);
                renderUrls();
                updateStats();
            }, 300);
        } else {
            state.urls = state.urls.filter(url => url.short_code !== code);
            renderUrls();
            updateStats();
        }

        showToast('Link deleted successfully.', 'success');
    } catch (error) {
        console.error('Error deleting link:', error);
        showToast('Failed to delete short URL.', 'error');
    }
}

// Copy URL Utility
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showToast('Copied to clipboard!', 'success');
    }).catch(err => {
        console.error('Clipboard copy failed:', err);
        showToast('Failed to copy to clipboard.', 'error');
    });
}

// QR Code Modal Management
let qrcodeInstance = null;

function openQRModal(code) {
    const urlObj = state.urls.find(u => u.short_code === code);
    if (!urlObj) return;

    const shortUrl = `${API_BASE_URL}/${code}`;
    state.activeQRUrl = shortUrl;

    elements.modalOriginalUrl.textContent = urlObj.original_url;
    elements.modalOriginalUrl.title = urlObj.original_url;
    elements.modalShortUrl.textContent = shortUrl;

    // Clear previous QR
    elements.qrcode.innerHTML = '';

    // Generate new QR Code
    qrcodeInstance = new QRCode(elements.qrcode, {
        text: shortUrl,
        width: 200,
        height: 200,
        colorDark: '#0f172a',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.H
    });

    // Open Modal
    elements.qrModal.classList.remove('hidden');
}

function closeModal() {
    elements.qrModal.classList.add('hidden');
    state.activeQRUrl = null;
    qrcodeInstance = null;
}

// Download QR Code as Image
function downloadQRCode() {
    // QRCode.js creates an image elements or canvas elements inside the container
    const img = elements.qrcode.querySelector('img');
    const canvas = elements.qrcode.querySelector('canvas');

    let imageSrc = null;

    if (img && img.src) {
        imageSrc = img.src;
    } else if (canvas) {
        imageSrc = canvas.toDataURL('image/png');
    }

    if (!imageSrc) {
        showToast('Could not generate download image.', 'error');
        return;
    }

    const downloadLink = document.createElement('a');
    downloadLink.href = imageSrc;
    downloadLink.download = `qrcode_${state.activeQRUrl.split('/').pop()}.png`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    showToast('Downloading QR Code image...', 'info');
}

// Search/Filter Functionality
function handleSearch(e) {
    const query = e.target.value.toLowerCase().trim();
    if (!query) {
        renderUrls();
        return;
    }

    const filtered = state.urls.filter(url =>
        url.original_url.toLowerCase().includes(query) ||
        url.short_code.toLowerCase().includes(query)
    );

    renderUrls(filtered);
}

// Toast Notifications System
function showToast(message, type = 'success') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let iconName = 'check-circle';
    if (type === 'error') iconName = 'alert-circle';
    if (type === 'warning') iconName = 'alert-triangle';
    if (type === 'info') iconName = 'info';

    toast.innerHTML = `
        <i data-lucide="${iconName}" class="toast-icon"></i>
        <span class="toast-message">${escapeHtml(message)}</span>
    `;

    elements.toastContainer.appendChild(toast);
    lucide.createIcons();

    // Auto remove toast after 3 seconds
    setTimeout(() => {
        toast.classList.add('removing');
        toast.addEventListener('transitionend', () => {
            toast.remove();
        });
    }, 3000);
}

// Helper Utilities
function isValidUrl(string) {
    try {
        const url = new URL(string);
        return url.protocol === 'http:' || url.protocol === 'https:';
    } catch (_) {
        return false;
    }
}

function escapeHtml(unsafe) {
    return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
