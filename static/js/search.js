// Elements
const form = document.getElementById('search-form');
const input = document.getElementById('search-input');
const statusEl = document.getElementById('search-status');
const listingCol = document.getElementById('listing-col');
const radiusSlider = document.getElementById('radius-slider');
const radiusVal = document.getElementById('radius-val');
const sortSelect = document.getElementById('sort-select');
const locateBtn = document.getElementById('locate-btn');
const facilityFilters = document.getElementById('facility-filters');

// Dialog Modals
const detailsDialog = document.getElementById('details-dialog');
const bookingDialog = document.getElementById('booking-dialog');
const reviewDialog = document.getElementById('review-dialog');

// Dialog forms
const bookingForm = document.getElementById('booking-form');
const reviewForm = document.getElementById('review-form');

// Global Leaflet objects & Search coordinates
let map, markers = {}, activeId = null;
let searchCenter = null; // { lat, lng }
let lastResults = []; // raw results from search API
let activeCircle = null;
let centerMarker = null;

// Initial state
const avatarEmojis = {
  'dog-1': '🐶', 'dog-2': '🐕', 'cat-1': '🐱', 'cat-2': '🐈',
  'rabbit-1': '🐇', 'bird-1': '🦜', 'hamster-1': '🐹', 'koala-1': '🐨'
};

function getAvatarEmoji(avatarName) {
  return avatarEmojis[avatarName] || '🐶';
}

function initMap() {
  map = L.map('map', { zoomControl: true }).setView([20.5937, 78.9629], 5); // India default
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);
}
initMap();

// Geocoding helper
async function geocode(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
  if (!res.ok) throw new Error('Geocoding failed');
  const data = await res.json();
  if (!data.length) return null;
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), label: data[0].display_name };
}

// Reverse geocoding helper (for geolocation)
async function reverseGeocode(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
  const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
  if (!res.ok) return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
  const data = await res.json();
  return data.display_name || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

// -------------------------------------------------------- Filter & Sort ---
function getSelectedFacilities() {
  return Array.from(facilityFilters.querySelectorAll('.filter-pill.active')).map(pill => pill.dataset.facility);
}

function getRadius() {
  return parseInt(radiusSlider.value);
}

function processAndRender() {
  if (!searchCenter) return;

  const selectedFacilities = getSelectedFacilities();
  const sortBy = sortSelect.value;

  // 1. Filter by facility tags
  let filtered = lastResults.filter(h => {
    return selectedFacilities.every(facility => h.facilities.includes(facility));
  });

  // 2. Sort results
  if (sortBy === 'distance') {
    filtered.sort((a, b) => a.distance_km - b.distance_km);
  } else if (sortBy === 'price') {
    filtered.sort((a, b) => a.price - b.price);
  } else if (sortBy === 'rating') {
    filtered.sort((a, b) => b.avg_rating - a.avg_rating);
  }

  renderListing(filtered);
  renderMarkers(filtered);
}

// ------------------------------------------------------------- Listings ---
function renderListing(results) {
  if (!results.length) {
    listingCol.innerHTML = `
      <div class="listing-empty">
        No pet handlers matching those filters found nearby.<br>
        Try expanding your search radius or selecting fewer facilities.
      </div>`;
    return;
  }

  listingCol.innerHTML = results.map(h => {
    const starsStr = h.avg_rating > 0 ? `⭐ ${h.avg_rating} (${h.review_count})` : '⭐ New';
    return `
      <div class="handler-card" id="card-${h.id}" data-id="${h.id}">
        <span class="handler-card-avatar">${getAvatarEmoji(h.avatar)}</span>
        <div class="handler-card-info">
          <div class="card-header-row">
            <h3>${h.full_name}</h3>
            <span class="card-rating-badge">${starsStr}</span>
          </div>
          <div class="card-meta-row">
            <span class="handler-distance">${h.distance_km} km away</span>
            <span class="card-price-badge">$${h.price}/day</span>
          </div>
          <p>${h.address}</p>
          <p>🕒 ${h.working_hours}</p>
          <div class="facility-tags">
            ${h.facilities.map(f => `<span class="tag">${f}</span>`).join('')}
          </div>
        </div>
      </div>
    `;
  }).join('');

  listingCol.querySelectorAll('.handler-card').forEach(card => {
    card.addEventListener('click', () => selectHandler(parseInt(card.dataset.id), true));
  });
}

// -------------------------------------------------------------- Markers ---
function renderMarkers(results) {
  // Clear old markers
  Object.values(markers).forEach(m => map.removeLayer(m));
  markers = {};

  // Clear old circle & center marker
  if (activeCircle) map.removeLayer(activeCircle);
  if (centerMarker) map.removeLayer(centerMarker);

  if (!searchCenter) return;

  // Add search center marker
  centerMarker = L.marker([searchCenter.lat, searchCenter.lng], {
    icon: L.divIcon({ className: 'center-marker', iconSize: [14, 14], iconAnchor: [7, 7] }),
    zIndexOffset: 1000
  }).addTo(map);

  // Add search area radius circle
  activeCircle = L.circle([searchCenter.lat, searchCenter.lng], {
    radius: getRadius() * 1000,
    color: '#1f3d2b',
    fillColor: '#1f3d2b',
    fillOpacity: 0.05,
    weight: 1.5,
    dashArray: '4, 4'
  }).addTo(map);

  const bounds = [[searchCenter.lat, searchCenter.lng]];

  // Render handler markers
  results.forEach(h => {
    const isAct = h.id === activeId;
    const customIcon = L.divIcon({
      html: `<div class="mascot-marker ${isAct ? 'active' : ''}" id="marker-${h.id}">${getAvatarEmoji(h.avatar)}</div>`,
      className: 'custom-mascot-icon',
      iconSize: [38, 38],
      iconAnchor: [19, 19]
    });

    const marker = L.marker([h.latitude, h.longitude], { icon: customIcon }).addTo(map);
    
    // Popup on hover / click
    const starsStr = h.avg_rating > 0 ? `⭐ ${h.avg_rating} (${h.review_count})` : '⭐ New';
    marker.bindPopup(`
      <div class="popup-card">
        <div class="popup-title">${h.full_name}</div>
        <div class="popup-line"><strong>Rate:</strong> $${h.price}/day &nbsp;·&nbsp; ${starsStr}</div>
        <div class="popup-line">🕒 ${h.working_hours}</div>
        <div class="popup-line">📍 ${h.address}</div>
      </div>
    `);

    marker.on('click', () => {
      selectHandler(h.id, false);
    });

    markers[h.id] = marker;
    bounds.push([h.latitude, h.longitude]);
  });

  // Fit bounds to show center + all matching results
  if (results.length > 0) {
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 15 });
  } else {
    // Just zoom to radius circle bounds
    map.fitBounds(activeCircle.getBounds(), { padding: [20, 20] });
  }
}

// ------------------------------------------------------------- Details ---
async function openDetailsModal(id) {
  const handler = lastResults.find(h => h.id === id);
  if (!handler) return;

  activeId = id;

  // Set header details
  document.getElementById('detail-avatar').textContent = getAvatarEmoji(handler.avatar);
  document.getElementById('detail-name').textContent = handler.full_name;
  document.getElementById('detail-price').textContent = `$${handler.price}/day`;
  
  const starsText = handler.avg_rating > 0 ? `⭐ ${handler.avg_rating} (${handler.review_count} reviews)` : '⭐ New';
  document.getElementById('detail-stars').textContent = starsText;

  // Set sections
  document.getElementById('detail-bio').textContent = handler.bio || `${handler.full_name} is a loving pet carer ready to look after your companion!`;
  document.getElementById('detail-phone').textContent = handler.phone;
  document.getElementById('detail-email').textContent = handler.email;
  document.getElementById('detail-address').textContent = handler.address;
  document.getElementById('detail-hours').textContent = handler.working_hours;

  // Facilities tags
  const facCol = document.getElementById('detail-facilities');
  facCol.innerHTML = handler.facilities.map(f => `<span class="tag">${f}</span>`).join('');

  // Load reviews list
  const reviewsList = document.getElementById('detail-reviews-list');
  reviewsList.innerHTML = '<p class="no-reviews">Loading reviews...</p>';

  try {
    const res = await fetch(`/api/handlers/${id}/reviews`);
    const reviewsData = await res.json();
    const reviews = reviewsData.results || [];

    if (!reviews.length) {
      reviewsList.innerHTML = '<p class="no-reviews">No reviews yet. Be the first to leave one!</p>';
    } else {
      reviewsList.innerHTML = reviews.map(r => `
        <div class="review-item">
          <div class="review-meta">
            <span class="review-reviewer">${r.reviewer_name}</span>
            <span class="review-rating">${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
            <span class="review-date">${r.created_at.split(' ')[0]}</span>
          </div>
          <p class="review-comment">${r.comment}</p>
        </div>
      `).join('');
    }
  } catch (err) {
    reviewsList.innerHTML = '<p class="no-reviews error">Failed to load reviews.</p>';
  }

  // Setup modal action triggers
  document.getElementById('book-now-btn').onclick = () => openBookingModal(handler);
  document.getElementById('write-review-btn').onclick = () => openReviewModal(handler);

  detailsDialog.showModal();
}

function selectHandler(id, fromList) {
  activeId = id;

  // Active state styling in listing column
  listingCol.querySelectorAll('.handler-card').forEach(c => c.classList.remove('active'));
  const card = document.getElementById(`card-${id}`);
  if (card) {
    card.classList.add('active');
    if (!fromList) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  // Focus marker on map
  const marker = markers[id];
  if (marker) {
    // Add active styling class to mascot markers on map
    document.querySelectorAll('.mascot-marker').forEach(m => m.classList.remove('active'));
    const markerDom = document.getElementById(`marker-${id}`);
    if (markerDom) markerDom.classList.add('active');

    map.flyTo(marker.getLatLng(), 15, { duration: 0.6 });
    marker.openPopup();
  }

  // If clicked from a marker popup or double clicked, open detailed modal!
  if (!fromList) {
    setTimeout(() => { openDetailsModal(id); }, 300);
  } else {
    // Open on card click directly for rich premium details pane
    openDetailsModal(id);
  }
}

// -------------------------------------------------------- Dialog Modals ---
function openBookingModal(handler) {
  detailsDialog.close();
  document.getElementById('booking-handler-id').value = handler.id;
  document.getElementById('booking-handler-title').textContent = `Submit a care request to ${handler.full_name}`;
  document.getElementById('booking-msg').textContent = '';
  document.getElementById('booking-msg').className = 'form-msg';
  bookingForm.reset();
  bookingDialog.showModal();
}

function openReviewModal(handler) {
  detailsDialog.close();
  document.getElementById('review-handler-id').value = handler.id;
  document.getElementById('review-handler-title').textContent = `Share your experience with ${handler.full_name}`;
  document.getElementById('review-msg').textContent = '';
  document.getElementById('review-msg').className = 'form-msg';
  reviewForm.reset();
  resetStarsInput();
  reviewDialog.showModal();
}

// Reopen details dialog on sub-modal close
bookingDialog.addEventListener('close', () => {
  const handlerId = document.getElementById('booking-handler-id').value;
  if (handlerId) {
    openDetailsModal(parseInt(handlerId));
  }
});

reviewDialog.addEventListener('close', () => {
  const handlerId = document.getElementById('review-handler-id').value;
  if (handlerId) {
    openDetailsModal(parseInt(handlerId));
  }
});

// Review stars picker interaction
const starsInput = document.getElementById('stars-input');
const reviewRatingInput = document.getElementById('review-rating');

starsInput.querySelectorAll('span').forEach(star => {
  star.addEventListener('click', () => {
    const val = parseInt(star.dataset.star);
    reviewRatingInput.value = val;
    highlightStars(val);
  });
});

function highlightStars(val) {
  starsInput.querySelectorAll('span').forEach(star => {
    const starVal = parseInt(star.dataset.star);
    if (starVal <= val) {
      star.classList.add('selected');
    } else {
      star.classList.remove('selected');
    }
  });
}

function resetStarsInput() {
  reviewRatingInput.value = '5';
  highlightStars(5);
}

// Submit Booking form
bookingForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = document.getElementById('booking-submit-btn');
  const msgEl = document.getElementById('booking-msg');

  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting Request...';

  const payload = {
    handler_id: document.getElementById('booking-handler-id').value,
    owner_name: document.getElementById('booking-owner-name').value.trim(),
    pet_name: document.getElementById('booking-pet-name').value.trim(),
    owner_phone: document.getElementById('booking-owner-phone').value.trim(),
    owner_email: document.getElementById('booking-owner-email').value.trim(),
    pet_type: document.getElementById('booking-pet-type').value,
    start_date: document.getElementById('booking-start-date').value,
    end_date: document.getElementById('booking-end-date').value,
    message: document.getElementById('booking-message').value.trim()
  };

  try {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit booking');

    msgEl.textContent = 'Success! Your booking request was sent to the pet handler.';
    msgEl.className = 'form-msg success';
    
    setTimeout(() => {
      bookingDialog.close();
    }, 1500);
  } catch (err) {
    msgEl.textContent = err.message;
    msgEl.className = 'form-msg error';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Booking Request';
  }
});

// Submit Review Form
reviewForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const submitBtn = document.getElementById('review-submit-btn');
  const msgEl = document.getElementById('review-msg');
  const handlerId = document.getElementById('review-handler-id').value;

  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting Review...';

  const payload = {
    reviewer_name: document.getElementById('review-reviewer-name').value.trim(),
    rating: reviewRatingInput.value,
    comment: document.getElementById('review-comment').value.trim()
  };

  try {
    const res = await fetch(`/api/handlers/${handlerId}/reviews`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to submit review');

    msgEl.textContent = 'Success! Thank you for your review.';
    msgEl.className = 'form-msg success';

    // Reload search to update average stars list
    await reloadCurrentSearch();

    // Close review modal to trigger details modal reopen
    setTimeout(() => {
      reviewDialog.close();
    }, 1200);
  } catch (err) {
    msgEl.textContent = err.message;
    msgEl.className = 'form-msg error';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Review';
  }
});

// ------------------------------------------------------------- Core Search ---
async function performSearch(lat, lng, label) {
  searchCenter = { lat, lng };
  const radius = getRadius();
  
  statusEl.textContent = `Searching within ${radius} km of ${label}…`;
  listingCol.innerHTML = `<div class="listing-empty">Searching…</div>`;

  try {
    const res = await fetch(`/api/handlers/search?lat=${lat}&lng=${lng}&radius_km=${radius}`);
    const data = await res.json();
    lastResults = data.results || [];

    statusEl.textContent = `${data.count} pet handler${data.count === 1 ? '' : 's'} found near ${label}`;
    
    // Sort, Filter & Render
    processAndRender();
  } catch (err) {
    console.error(err);
    statusEl.textContent = 'Search failed. Please try again.';
    listingCol.innerHTML = `<div class="listing-empty">Search failed.</div>`;
  }
}

async function reloadCurrentSearch() {
  if (!searchCenter) return;
  const radius = getRadius();
  try {
    const res = await fetch(`/api/handlers/search?lat=${searchCenter.lat}&lng=${searchCenter.lng}&radius_km=${radius}`);
    const data = await res.json();
    lastResults = data.results || [];
    processAndRender();
  } catch (err) {
    console.error(err);
  }
}

// --------------------------------------------------------- Event Bindings ---
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const query = input.value.trim();
  if (!query) return;

  statusEl.textContent = 'Locating area…';
  listingCol.innerHTML = `<div class="listing-empty">Searching location…</div>`;

  try {
    const loc = await geocode(query);
    if (!loc) {
      statusEl.textContent = "Could not resolve that address. Please try again.";
      listingCol.innerHTML = `<div class="listing-empty">Location not found.</div>`;
      return;
    }
    
    map.setView([loc.lat, loc.lng], 13);
    performSearch(loc.lat, loc.lng, loc.label);
  } catch (err) {
    console.error(err);
    statusEl.textContent = 'Geocoding request failed.';
  }
});

// Radius Slider change
radiusSlider.addEventListener('input', () => {
  radiusVal.textContent = radiusSlider.value;
});
radiusSlider.addEventListener('change', () => {
  if (searchCenter) {
    performSearch(searchCenter.lat, searchCenter.lng, input.value.trim() || 'selected area');
  }
});

// Sort / Filter change
sortSelect.addEventListener('change', processAndRender);

// Toggling pills
facilityFilters.querySelectorAll('.filter-pill').forEach(pill => {
  pill.addEventListener('click', () => {
    pill.classList.toggle('active');
    processAndRender();
  });
});

// Geolocation click
locateBtn.addEventListener('click', () => {
  statusEl.textContent = 'Getting your current location…';
  if (!navigator.geolocation) {
    statusEl.textContent = 'Geolocation is not supported by your browser.';
    return;
  }

  navigator.geolocation.getCurrentPosition(async (pos) => {
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    map.setView([lat, lng], 13);
    
    statusEl.textContent = 'Resolving local address…';
    const addressLabel = await reverseGeocode(lat, lng);
    input.value = addressLabel;

    performSearch(lat, lng, addressLabel);
  }, (err) => {
    console.error(err);
    statusEl.textContent = 'Failed to retrieve location. Please type your location manually.';
  });
});
