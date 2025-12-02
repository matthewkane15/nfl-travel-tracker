// --- CONFIGURATION ---
const DATA_FOLDER = 'nfl_travel_data/';   
const LOGO_FOLDER = 'data/';              
const MAX_WEEK = 18; 
const ANIMATION_SPEED = 1; // Speed for drawing the travel line

// --- Global Variables ---
let map;
let teamData = null;
let currentMarker = null;
let animationFrameId = null; 
let lineProgress = 0; 

// --- DOM Elements ---
const slider = document.getElementById('week-slider');
const weekDisplay = document.getElementById('current-week-display');
const milesDisplay = document.getElementById('cumulative-miles');
const detailsDisplay = document.getElementById('weekly-details');
const teamHeader = document.getElementById('team-header');
const prevWeekBtn = document.getElementById('prev-week-btn');
const returnBtn = document.getElementById('return-btn'); 

// --- Helper Function ---
function getTeamNameFromUrl() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('team');
}

// --- Map Initialization ---
function initMap(homeLong, homeLat) {
    map = new mapboxgl.Map({
        container: 'map',
        style: 'mapbox://styles/mapbox/outdoors-v12', 
        center: [homeLong, homeLat], 
        zoom: 4.5
    });

    map.on('load', () => {
        // Add 3D Terrain Source and Exaggeration
        map.addSource('mapbox-dem', {
            'type': 'raster-dem',
            'url': 'mapbox://mapbox/terrain-rgb',
            'tileSize': 512,
            'maxzoom': 14
        });
        map.setTerrain({ 'source': 'mapbox-dem', 'exaggeration': 1.5 }); 

        // Add GeoJSON source for the route line
        map.addSource('team-route', {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] }
        });
        
        // Add line layer (elevated line)
        map.addLayer({
            id: 'route-line',
            type: 'line',
            source: 'team-route',
            layout: { 'line-join': 'round', 'line-cap': 'round' },
            paint: {
                'line-color': '#cc0033', 
                'line-width': 4,
                'line-opacity': 0.8
            }
        });
        
        // Initialize the Custom Marker (logo)
        const el = document.createElement('div');
        el.className = 'team-logo-marker';
        el.style.backgroundImage = `url(${LOGO_FOLDER}${teamData.clean_name}_logo.png)`;
        
        currentMarker = new mapboxgl.Marker(el)
            .setLngLat([homeLong, homeLat]) 
            .addTo(map);

        updateMap(0); // START AT WEEK 0 (Home Location)
        animateRoute(); // Start the animation loop
    });
}

// --- Animation Function (Draws the line and moves the marker slowly) ---
function animateRoute() {
    if (!map || !map.isStyleLoaded() || !teamData) {
        animationFrameId = requestAnimationFrame(animateRoute);
        return;
    }

    const routeSource = map.getSource('team-route');
    // Ensure the source exists and has data before proceeding
    const fullCoords = routeSource && routeSource._data && routeSource._data.geometry ? routeSource._data.geometry.coordinates : [];
    
    // Check if the current route has segments to animate (i.e., we are past Week 0)
    if (fullCoords.length <= 1) {
        animationFrameId = requestAnimationFrame(animateRoute);
        return;
    }

    const totalSegments = fullCoords.length - 1;
    const currentSegmentIndex = Math.floor(lineProgress * totalSegments);
    const segmentProgress = (lineProgress * totalSegments) - currentSegmentIndex;

    let animatedCoords = [];
    let currentMarkerCoord = fullCoords[0]; 

    // 1. Draw all fully completed segments
    animatedCoords.push(fullCoords[0]);
    for (let i = 0; i < currentSegmentIndex; i++) {
        animatedCoords.push(fullCoords[i + 1]);
    }

    // 2. Draw the partially completed segment and move the marker
    if (currentSegmentIndex < totalSegments) {
        const start = fullCoords[currentSegmentIndex];
        const end = fullCoords[currentSegmentIndex + 1];

        // Linear interpolation to find the exact point on the line
        const partialCoord = [
            start[0] + (end[0] - start[0]) * segmentProgress,
            start[1] + (end[1] - start[1]) * segmentProgress
        ];
        
        animatedCoords.push(partialCoord);
        currentMarkerCoord = partialCoord;
    } else {
        // Animation is complete for the final segment
        currentMarkerCoord = fullCoords[fullCoords.length - 1];
    }
    
    // NOTE: We rely on updateMap to set the final position, but for the animation 
    // itself, we update the marker along the line's drawn path.
    // The immediate update in updateMap ensures correctness when the user clicks the slider.
    if (lineProgress < 1.0 && currentMarker) {
        currentMarker.setLngLat(currentMarkerCoord);
    }


    // Update line data
    routeSource.setData({
        type: 'Feature',
        geometry: {
            type: 'LineString',
            coordinates: animatedCoords
        }
    });
    
    // Advance the progress 
    lineProgress += ANIMATION_SPEED; 
    
    if (lineProgress > 1.0) {
        lineProgress = 1.0; 
    }

    animationFrameId = requestAnimationFrame(animateRoute);
}


// --- Data Fetching ---
async function loadTeamData(teamCleanName) {
    try {
        const filePath = `${DATA_FOLDER}${teamCleanName}_schedule.json`;
        const response = await fetch(filePath);
        if (!response.ok) {
            teamHeader.textContent = `Error: Data file not found for ${teamCleanName}.`;
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        teamData = await response.json();
        
        // Add the clean_name to teamData for logo URL construction later
        teamData.clean_name = teamCleanName;

        teamHeader.textContent = `${teamData.team} Travel Tracker`;
        document.getElementById('map-title').textContent = `${teamData.team} Travel Tracker Map`;
        
        // Mapbox uses [longitude, latitude]
        const homeCoordsMapbox = [teamData.home_coords[1], teamData.home_coords[0]];
        initMap(homeCoordsMapbox[0], homeCoordsMapbox[1]);

    } catch (error) {
        console.error("Error loading team data:", error);
    }
}

// ----------------------------------------------------------------------
// --- Map Update Logic (Handles Week 0 and general week updates) ---
// ----------------------------------------------------------------------
function updateMap(week) {
    if (!teamData || !map.isStyleLoaded()) return;

    const homeCoordsMapbox = [teamData.home_coords[1], teamData.home_coords[0]];
    const currentWeekValue = parseInt(week);

    // --- CASE 1: WEEK 0 (Home Location) ---
    if (currentWeekValue === 0) {
        weekDisplay.textContent = 'Home';
        milesDisplay.textContent = '0 Miles';
        detailsDisplay.textContent = 'Team is currently at their home stadium (Pre-season/Bye).';
        
        // Route is just the home point (no line drawn)
        map.getSource('team-route').setData({
            type: 'Feature',
            geometry: { type: 'LineString', coordinates: [homeCoordsMapbox] }
        });
        
        // FIX: Immediately move marker to home location and fly there
        if (currentMarker) currentMarker.setLngLat(homeCoordsMapbox);
        map.flyTo({ center: homeCoordsMapbox, speed: 0.8, zoom: 4.5, essential: true });
        
        // Reset animation progress so the line remains undrawn
        lineProgress = 1.0; 
        prevWeekBtn.disabled = true;
        
        return; 
    }
    
    // --- CASE 2: WEEK 1-18 ---
    const schedule = teamData.schedule;
    // Arrays are 0-indexed, so week 1 is index 0
    const currentWeekData = schedule[currentWeekValue - 1]; 
    
    if (!currentWeekData) return; 

    // --- 1. Update Display Panel ---
    weekDisplay.textContent = currentWeekValue;
    milesDisplay.textContent = `${currentWeekData.cumulative_miles.toLocaleString()} Miles`;

    let gameDetailText = '';
    if (currentWeekData.is_bye) {
        gameDetailText = `Week ${currentWeekValue}: BYE WEEK (0 miles travel).`;
    } else if (currentWeekData.is_away) {
        gameDetailText = `Week ${currentWeekValue}: @ ${currentWeekData.game} (Round Trip: ${currentWeekData.weekly_miles.toLocaleString()} miles).`;
    } else {
        gameDetailText = `Week ${currentWeekValue}: HOME Game vs. ${currentWeekData.game} (0 miles travel).`;
    }
    detailsDisplay.textContent = gameDetailText;


    // --- 2. Build Route Coordinates (includes week 0 starting point) ---
    const routeCoords = [];
    routeCoords.push(homeCoordsMapbox);
    
    for (let i = 0; i < currentWeekValue; i++) {
        const segment = schedule[i];
        const endCoordsMapbox = [segment.end_coords[1], segment.end_coords[0]];
        
        // Ensure the last coordinate added is the current week's destination
        if (i === currentWeekValue - 1) {
            routeCoords.push(endCoordsMapbox);
        } else {
            // For all intermediate weeks, if the game was away, include the home coordinates 
            // to show the round trip travel pattern between weeks
            if (segment.is_away) {
                routeCoords.push(endCoordsMapbox);
                routeCoords.push(homeCoordsMapbox);
            } else {
                // If it was a home game, the team stayed home, so just confirm home coords
                routeCoords.push(homeCoordsMapbox); 
            }
        }
    }
    
    // Update map source with the full route for the selected week
    map.getSource('team-route').setData({
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: routeCoords }
    });
    
    // --- 3. Reset and Restart Animation ---
    lineProgress = 0; 
    cancelAnimationFrame(animationFrameId); 
    animationFrameId = requestAnimationFrame(animateRoute); 

    // --- 4. Move Marker and Fly To Final Location ---
    const markerCoords = [currentWeekData.end_coords[1], currentWeekData.end_coords[0]];
    
    // FIX: Immediately update the marker position so it's correct instantly
    if (currentMarker) {
        currentMarker.setLngLat(markerCoords);
    }
    
    map.flyTo({
        center: markerCoords,
        speed: 0.8,
        zoom: currentWeekData.is_away ? 5 : 4.5,
        essential: true
    });
    
    prevWeekBtn.disabled = currentWeekValue <= 0;
}

// --- Main Execution and Event Listeners ---
document.addEventListener('DOMContentLoaded', () => {
    const teamCleanName = getTeamNameFromUrl();

    if (!teamCleanName) {
        // Fallback safety to ensure a team is selected
        window.location.href = 'index.html';
        return;
    }

    // --- Navigation Logic (Slider and Previous Button only) ---
    function handleWeekChange(delta) {
        const currentWeek = parseInt(slider.value);
        const newWeek = currentWeek + delta;

        // Slider range is 0 to 18
        if (newWeek >= 0 && newWeek <= MAX_WEEK) {
            slider.value = newWeek;
            updateMap(newWeek);
        }
    }

    // Slider input handler (Primary control)
    slider.addEventListener('input', (e) => {
        const week = parseInt(e.target.value);
        updateMap(week);
    });

    // 'Previous' button handler
    prevWeekBtn.addEventListener('click', () => handleWeekChange(-1));
    
    // Return Button Handler
    returnBtn.addEventListener('click', () => {
        // Cancels any running animation before navigating
        if (animationFrameId) {
            cancelAnimationFrame(animationFrameId);
        }
        window.location.href = 'index.html';
    });


    loadTeamData(teamCleanName);
});