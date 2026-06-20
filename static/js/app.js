// Global State
let allNotes = [];
let filteredNotes = [];
let currentFilter = 'all';
let currentSearchQuery = '';
let activeSelectedNote = null;
let activeTweetStyle = 'tech';

// Circle Progress Ring Config
const circleRadius = 10;
const circleCircumference = 2 * Math.PI * circleRadius; // ~62.83

// DOM Elements
const elements = {
    btnRefresh: document.getElementById('btn-refresh'),
    connectionStatus: document.getElementById('connection-status'),
    statusLabel: document.querySelector('.status-badge .status-label'),
    searchInput: document.getElementById('search-input'),
    filterButtons: document.querySelectorAll('.filter-btn'),
    feedStream: document.getElementById('feed-stream'),
    loadingState: document.getElementById('loading-state'),
    emptyState: document.getElementById('empty-state'),
    feedLastUpdated: document.getElementById('feed-last-updated'),
    
    // Counts
    countAll: document.getElementById('count-all'),
    countFeature: document.getElementById('count-feature'),
    countAnnouncement: document.getElementById('count-announcement'),
    countIssue: document.getElementById('count-issue'),
    countDeprecation: document.getElementById('count-deprecation'),
    
    // Insights
    statDays: document.getElementById('stat-days'),
    statAvg: document.getElementById('stat-avg'),
    
    // Modal Elements
    tweetModal: document.getElementById('tweet-modal'),
    modalClose: document.getElementById('modal-close'),
    previewBadge: document.getElementById('preview-badge'),
    previewDate: document.getElementById('preview-date'),
    previewText: document.getElementById('preview-text'),
    tweetPresets: document.querySelectorAll('.preset-btn'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charProgress: document.getElementById('char-progress'),
    charText: document.getElementById('char-text'),
    btnCopyTweet: document.getElementById('btn-copy-tweet'),
    btnPostTweet: document.getElementById('btn-post-tweet'),
    
    // Toast
    toast: document.getElementById('toast'),
    toastMessage: document.getElementById('toast-message')
};

// Initial Setup
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    fetchNotes();
    initProgressRing();
});

// Configure SVG progress ring defaults
function initProgressRing() {
    if (elements.charProgress) {
        elements.charProgress.style.strokeDasharray = `${circleCircumference} ${circleCircumference}`;
        elements.charProgress.style.strokeDashoffset = circleCircumference;
    }
}

// Set up Event Handlers
function setupEventListeners() {
    // Refresh button
    elements.btnRefresh.addEventListener('click', () => {
        fetchNotes();
    });
    
    // Search input
    elements.searchInput.addEventListener('input', (e) => {
        currentSearchQuery = e.target.value.toLowerCase().trim();
        applyFiltersAndSearch();
    });
    
    // Filter tags
    elements.filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.dataset.type;
            applyFiltersAndSearch();
        });
    });
    
    // Modal close
    elements.modalClose.addEventListener('click', closeTweetModal);
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) {
            closeTweetModal();
        }
    });
    
    // Tweet styles presets
    elements.tweetPresets.forEach(btn => {
        btn.addEventListener('click', () => {
            elements.tweetPresets.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            activeTweetStyle = btn.dataset.style;
            updateTweetTextarea();
        });
    });
    
    // Tweet textarea typing
    elements.tweetTextarea.addEventListener('input', () => {
        updateCharCount();
    });
    
    // Copy Tweet button
    elements.btnCopyTweet.addEventListener('click', () => {
        const text = elements.tweetTextarea.value;
        navigator.clipboard.writeText(text).then(() => {
            showToast('Copied to clipboard!');
        }).catch(err => {
            console.error('Could not copy text: ', err);
            showToast('Failed to copy', true);
        });
    });
    
    // Post Tweet on X
    elements.btnPostTweet.addEventListener('click', () => {
        const text = elements.tweetTextarea.value;
        if (text.length > 280) {
            showToast('Tweet exceeds character limit!', true);
            return;
        }
        const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterIntentUrl, '_blank');
        closeTweetModal();
        showToast('Redirected to X/Twitter!');
    });
}

// Fetch notes from Flask Backend
async function fetchNotes() {
    setLoadingState(true);
    try {
        const response = await fetch('/api/notes');
        const data = await response.json();
        
        if (data.success) {
            allNotes = data.notes;
            
            // Format timestamp for display
            const now = new Date();
            const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            elements.feedLastUpdated.textContent = `Last updated today at ${timeStr}`;
            
            // Apply calculations and render
            updateFiltersCount();
            applyFiltersAndSearch();
            updateInsights();
            
            elements.connectionStatus.className = 'status-badge connected';
            elements.statusLabel.textContent = 'Live Feed Connected';
        } else {
            throw new Error(data.error || 'Server error occurred');
        }
    } catch (err) {
        console.error('Error fetching release notes:', err);
        elements.connectionStatus.className = 'status-badge error';
        elements.statusLabel.textContent = 'Connection Error';
        showToast('Failed to load release notes', true);
    } finally {
        setLoadingState(false);
    }
}

// UI State Switcher
function setLoadingState(isLoading) {
    if (isLoading) {
        elements.btnRefresh.disabled = true;
        elements.btnRefresh.querySelector('i').classList.add('spinning');
        elements.loadingState.classList.remove('hidden');
        elements.feedStream.classList.add('hidden');
        elements.emptyState.classList.add('hidden');
        
        elements.connectionStatus.className = 'status-badge loading';
        elements.statusLabel.textContent = 'Fetching feed...';
    } else {
        elements.btnRefresh.disabled = false;
        elements.btnRefresh.querySelector('i').classList.remove('spinning');
        elements.loadingState.classList.add('hidden');
    }
}

// Render count badge numbers
function updateFiltersCount() {
    const counts = {
        all: allNotes.length,
        Feature: 0,
        Announcement: 0,
        Issue: 0,
        Deprecation: 0
    };
    
    allNotes.forEach(note => {
        const type = note.type;
        if (counts.hasOwnProperty(type)) {
            counts[type]++;
        }
    });
    
    elements.countAll.textContent = counts.all;
    elements.countFeature.textContent = counts.Feature;
    elements.countAnnouncement.textContent = counts.Announcement;
    elements.countIssue.textContent = counts.Issue;
    elements.countDeprecation.textContent = counts.Deprecation;
}

// Filter and Search logic combined
function applyFiltersAndSearch() {
    filteredNotes = allNotes.filter(note => {
        // Apply Filter Tag
        const matchesFilter = (currentFilter === 'all' || note.type === currentFilter);
        
        // Apply Search Term
        const noteText = (note.text_content || '').toLowerCase();
        const noteDate = (note.date || '').toLowerCase();
        const noteType = (note.type || '').toLowerCase();
        const matchesSearch = !currentSearchQuery || 
                              noteText.includes(currentSearchQuery) || 
                              noteDate.includes(currentSearchQuery) ||
                              noteType.includes(currentSearchQuery);
        
        return matchesFilter && matchesSearch;
    });
    
    renderFeed();
}

// Generate Insights Panel Stats
function updateInsights() {
    if (allNotes.length === 0) {
        elements.statDays.textContent = '0';
        elements.statAvg.textContent = '0';
        return;
    }
    
    // Group updates by unique dates
    const uniqueDates = new Set(allNotes.map(n => n.date));
    const distinctDays = uniqueDates.size;
    const avgUpdates = (allNotes.length / Math.max(1, distinctDays)).toFixed(1);
    
    // Animate stats values
    animateValue(elements.statDays, 0, distinctDays, 800);
    animateValue(elements.statAvg, 0, parseFloat(avgUpdates), 800);
}

// Animate numbers for rich aesthetic
function animateValue(obj, start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        const currentVal = progress * (end - start) + start;
        obj.innerHTML = end % 1 === 0 ? Math.floor(currentVal) : currentVal.toFixed(1);
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
}

// HTML Renderer for the notes feed stream
function renderFeed() {
    elements.feedStream.innerHTML = '';
    
    if (filteredNotes.length === 0) {
        elements.feedStream.classList.add('hidden');
        elements.emptyState.classList.remove('hidden');
        return;
    }
    
    elements.emptyState.classList.add('hidden');
    elements.feedStream.classList.remove('hidden');
    
    // Group filtered notes by date
    const notesByDate = {};
    filteredNotes.forEach(note => {
        if (!notesByDate[note.date]) {
            notesByDate[note.date] = [];
        }
        notesByDate[note.date].push(note);
    });
    
    // Generate markup
    Object.keys(notesByDate).forEach(date => {
        const dateGroup = document.createElement('div');
        dateGroup.className = 'date-group';
        
        // Header
        const dateHeader = document.createElement('div');
        dateHeader.className = 'date-header';
        dateHeader.innerHTML = `<i class="fa-regular fa-calendar-days"></i> <span>${date}</span>`;
        dateGroup.appendChild(dateHeader);
        
        // Card wrapper
        const updatesWrapper = document.createElement('div');
        updatesWrapper.className = 'date-updates';
        
        notesByDate[date].forEach(note => {
            const card = document.createElement('div');
            // Normalize card type style classes
            const lowerType = (note.type || 'other').toLowerCase();
            const cardClass = ['feature', 'announcement', 'issue', 'deprecation'].includes(lowerType) ? lowerType : 'other';
            
            card.className = `update-card ${cardClass}-card`;
            card.innerHTML = `
                <div class="card-header">
                    <span class="badge ${cardClass}">${note.type}</span>
                    <div class="card-actions">
                        <button class="action-icon-btn copy-link-btn" data-link="${note.link}" title="Copy Link">
                            <i class="fa-solid fa-link"></i>
                        </button>
                        <button class="action-icon-btn tweet-btn" data-id="${note.id}" title="Tweet Update">
                            <i class="fa-brands fa-x-twitter"></i>
                        </button>
                    </div>
                </div>
                <div class="card-body">
                    ${note.content}
                </div>
            `;
            
            // Set up button listeners inside card
            card.querySelector('.copy-link-btn').addEventListener('click', (e) => {
                const targetLink = e.currentTarget.dataset.link;
                navigator.clipboard.writeText(targetLink).then(() => {
                    showToast('Direct link copied!');
                });
            });
            
            card.querySelector('.tweet-btn').addEventListener('click', (e) => {
                const noteId = e.currentTarget.dataset.id;
                const noteObj = allNotes.find(n => n.id === noteId);
                if (noteObj) {
                    openTweetModal(noteObj);
                }
            });
            
            updatesWrapper.appendChild(card);
        });
        
        dateGroup.appendChild(updatesWrapper);
        elements.feedStream.appendChild(dateGroup);
    });
}

// Open Tweet Composer Drawer/Modal
function openTweetModal(note) {
    activeSelectedNote = note;
    
    // Set preview box details
    const badgeClass = (note.type || 'other').toLowerCase();
    elements.previewBadge.className = `badge ${['feature', 'announcement', 'issue', 'deprecation'].includes(badgeClass) ? badgeClass : 'other'}`;
    elements.previewBadge.textContent = note.type;
    elements.previewDate.textContent = note.date;
    elements.previewText.textContent = note.text_content;
    
    // Setup presets buttons active state
    elements.tweetPresets.forEach(btn => {
        if (btn.dataset.style === activeTweetStyle) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
    
    // Update draft content
    updateTweetTextarea();
    
    // Open modal
    elements.tweetModal.classList.add('active');
    document.body.style.overflow = 'hidden'; // Lock background scroll
}

// Close Modal
function closeTweetModal() {
    elements.tweetModal.classList.remove('active');
    document.body.style.overflow = '';
}

// Calculate pre-draft tweet text structure based on type
function updateTweetTextarea() {
    if (!activeSelectedNote) return;
    
    const maxLen = 280;
    // X shortens URLs to 23 chars
    const linkLength = 23;
    const link = activeSelectedNote.link;
    const date = activeSelectedNote.date;
    const type = activeSelectedNote.type;
    const rawText = activeSelectedNote.text_content;
    
    let cleanText = rawText.replace(/\s+/g, ' ').trim();
    let draftText = "";
    
    if (activeTweetStyle === 'tech') {
        const header = `💻 #GCP BigQuery ${type}: `;
        const footer = `\n\nMore details:\n${link}`;
        // Available space calculation
        const reservedLen = header.length + footer.length - link.length + linkLength;
        const availableLen = maxLen - reservedLen - 3; // 3 chars for ellipsis
        
        if (cleanText.length > availableLen) {
            cleanText = cleanText.substring(0, availableLen) + "...";
        }
        draftText = header + cleanText + footer;
        
    } else if (activeTweetStyle === 'hype') {
        const header = `🚀 BigQuery just launched a new ${type.toLowerCase()}! `;
        const footer = `\n\nCheck out the update details:\n${link} #CloudTech`;
        const reservedLen = header.length + footer.length - link.length + linkLength;
        const availableLen = maxLen - reservedLen - 3;
        
        if (cleanText.length > availableLen) {
            cleanText = cleanText.substring(0, availableLen) + "...";
        }
        draftText = header + cleanText + footer;
        
    } else { // brief / minimalist style
        const header = `BigQuery ${type} (${date}): `;
        const footer = `\n${link}`;
        const reservedLen = header.length + footer.length - link.length + linkLength;
        const availableLen = maxLen - reservedLen - 3;
        
        if (cleanText.length > availableLen) {
            cleanText = cleanText.substring(0, availableLen) + "...";
        }
        draftText = header + cleanText + footer;
    }
    
    elements.tweetTextarea.value = draftText;
    updateCharCount();
}

// Update Character limit feedback
function updateCharCount() {
    const text = elements.tweetTextarea.value;
    
    // Simulate X's exact character calculation 
    // X shortens URLs to a fixed 23 characters length. We need to account for this.
    let calculatedLength = text.length;
    if (activeSelectedNote) {
        const rawLink = activeSelectedNote.link;
        if (text.includes(rawLink)) {
            // Replace link with 23 placeholder characters for length check
            calculatedLength = text.replace(rawLink, "a".repeat(23)).length;
        }
    }
    
    const remaining = 280 - calculatedLength;
    elements.charText.textContent = remaining;
    
    // Colors and Alert classes based on limits
    elements.charText.className = 'char-text';
    if (remaining <= 40 && remaining > 10) {
        elements.charText.classList.add('warning');
    } else if (remaining <= 10) {
        elements.charText.classList.add('danger');
    }
    
    // Disable primary button if limit exceeded
    if (remaining < 0) {
        elements.btnPostTweet.disabled = true;
        elements.btnPostTweet.style.opacity = 0.5;
        elements.btnPostTweet.style.cursor = 'not-allowed';
    } else {
        elements.btnPostTweet.disabled = false;
        elements.btnPostTweet.style.opacity = 1;
        elements.btnPostTweet.style.cursor = 'pointer';
    }
    
    // Animate progress circle offset
    const progressPercent = Math.max(0, Math.min(100, (calculatedLength / 280) * 100));
    const offset = circleCircumference - (progressPercent / 100) * circleCircumference;
    elements.charProgress.style.strokeDashoffset = offset;
    
    // Progress bar stroke color shift
    if (remaining <= 10) {
        elements.charProgress.style.stroke = '#ef4444'; // Red
    } else if (remaining <= 40) {
        elements.charProgress.style.stroke = '#f59e0b'; // Yellow/Orange
    } else {
        elements.charProgress.style.stroke = '#1da1f2'; // Twitter Blue
    }
}

// Toast Notifications System
function showToast(message, isError = false) {
    elements.toastMessage.textContent = message;
    
    if (isError) {
        elements.toast.classList.add('error-toast');
        elements.toast.querySelector('i').className = 'fa-solid fa-circle-exclamation';
    } else {
        elements.toast.classList.remove('error-toast');
        elements.toast.querySelector('i').className = 'fa-solid fa-circle-check';
    }
    
    elements.toast.classList.add('active');
    
    setTimeout(() => {
        elements.toast.classList.remove('active');
    }, 3000);
}
