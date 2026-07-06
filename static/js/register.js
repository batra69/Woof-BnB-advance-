// Register Fields
const addressInput = document.getElementById('address');
const pinStatus = document.getElementById('pin-status');
const resetBtn = document.getElementById('reset-pin-btn');
const form = document.getElementById('register-form');
const submitBtn = document.getElementById('submit-btn');
const formMsg = document.getElementById('form-msg');
const selectedAvatarInput = document.getElementById('selected-avatar');
const avatarOptions = document.querySelectorAll('.avatar-option');

let map, marker = null;
let pinManuallySet = false;
let currentCoords = null;
let debounceTimer = null;

// Initial state emojis for map marker previews
const avatarEmojis = {
  'dog-1': '🐶', 'dog-2': '🐕', 'cat-1': '🐱', 'cat-2': '🐈',
  'rabbit-1': '🐇', 'bird-1': '🦜', 'hamster-1': '🐹', 'koala-1': '🐨'
};

function getAvatarEmoji(avatarName) {
  return avatarEmojis[avatarName] || '🐶';
}

function initMap() {
  // Center map on India initially
  map = L.map('pin-map', { zoomControl: true }).setView([20.5937, 78.9629], 5);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
    maxZoom: 19,
  }).addTo(map);

  map.on('click', (e) => placePin(e.latlng.lat, e.latlng.lng, true));
}
initMap();

function getMarkerIcon() {
  const avatar = selectedAvatarInput.value;
  return L.divIcon({
    html: `<div class="mascot-marker active">${getAvatarEmoji(avatar)}</div>`,
    className: 'custom-mascot-icon',
    iconSize: [38, 38],
    iconAnchor: [19, 19]
  });
}

function placePin(lat, lng, manual) {
  currentCoords = { lat, lng };
  if (manual) pinManuallySet = true;

  if (!marker) {
    marker = L.marker([lat, lng], { draggable: true, icon: getMarkerIcon() }).addTo(map);
    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      currentCoords = { lat: pos.lat, lng: pos.lng };
      pinManuallySet = true;
      updatePinStatus();
    });
  } else {
    marker.setLatLng([lat, lng]);
  }

  map.setView([lat, lng], map.getZoom() < 13 ? 14 : map.getZoom());
  updatePinStatus();
}

function updatePinStatus() {
  if (!currentCoords) {
    pinStatus.textContent = 'Type an address to locate it, or click the map to drop a pin.';
    pinStatus.classList.remove('set');
    return;
  }
  const tag = pinManuallySet ? 'Pin set manually' : 'Pin set from address';
  pinStatus.textContent = `${tag} — ${currentCoords.lat.toFixed(5)}, ${currentCoords.lng.toFixed(5)}`;
  pinStatus.classList.add('set');
}

function resetPin() {
  if (marker) {
    map.removeLayer(marker);
    marker = null;
  }
  currentCoords = null;
  pinManuallySet = false;
  map.setView([20.5937, 78.9629], 5);
  updatePinStatus();
}

resetBtn.addEventListener('click', resetPin);

// Avatar Picker selection
avatarOptions.forEach(opt => {
  opt.addEventListener('click', () => {
    avatarOptions.forEach(o => o.classList.remove('active'));
    opt.classList.add('active');
    
    const avatar = opt.dataset.avatar;
    selectedAvatarInput.value = avatar;
    
    // Update marker icon dynamically if present
    if (marker) {
      marker.setIcon(getMarkerIcon());
    }
  });
});

async function geocodeAddress(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data.length) return null;
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
}

addressInput.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  const query = addressInput.value.trim();
  if (query.length < 4) return;

  if (pinManuallySet) return;

  debounceTimer = setTimeout(async () => {
    const loc = await geocodeAddress(query);
    if (loc) placePin(loc.lat, loc.lng, false);
  }, 600);
});

// Form Submission
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  formMsg.textContent = '';
  formMsg.className = 'form-msg';

  if (!currentCoords) {
    formMsg.textContent = 'Please locate or click the map to set your pin before submitting.';
    formMsg.className = 'form-msg error';
    return;
  }

  const facilities = Array.from(
    document.querySelectorAll('input[name="facilities"]:checked')
  ).map(cb => cb.value);

  const payload = {
    full_name: document.getElementById('full_name').value.trim(),
    address: addressInput.value.trim(),
    phone: document.getElementById('phone').value.trim(),
    email: document.getElementById('email').value.trim(),
    working_hours: document.getElementById('working_hours').value.trim(),
    price: parseFloat(document.getElementById('price').value),
    bio: document.getElementById('bio').value.trim(),
    avatar: selectedAvatarInput.value,
    latitude: currentCoords.lat,
    longitude: currentCoords.lng,
    facilities,
  };

  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting…';

  try {
    const res = await fetch('/api/handlers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.error || 'Registration failed');
    }

    formMsg.textContent = 'Registered successfully! Redirecting to search…';
    formMsg.className = 'form-msg success';
    setTimeout(() => { window.location.href = '/'; }, 1800);
  } catch (err) {
    formMsg.textContent = err.message;
    formMsg.className = 'form-msg error';
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit registration';
  }
});
