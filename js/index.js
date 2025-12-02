// --- Configuration ---
const LOGO_FOLDER = 'data/';
const MAP_PAGE = 'map.html';

/**
 * Creates the HTML structure for a single team card.
 * @param {object} team - Object containing team name and clean name.
 * @returns {HTMLDivElement} The created team card element.
 */
function createTeamCard(team) {
    const card = document.createElement('div');
    card.className = 'team-card';
    card.dataset.team = team.clean_name;

    // Logo element
    const logo = document.createElement('img');
    logo.className = 'team-logo';
    // Construct the path to the logo image
    logo.src = `${LOGO_FOLDER}${team.clean_name}_logo.png`;
    logo.alt = `${team.name} Logo`;

    // Handle broken images by loading a simple placeholder
    logo.onerror = function() {
        console.warn(`Could not load logo for ${team.name} at path: ${logo.src}. Using placeholder.`);
        this.src = 'https://placehold.co/80x80/222/FFF?text=NFL';
    };

    // Name element
    const name = document.createElement('p');
    name.className = 'team-name';
    name.textContent = team.name;

    card.appendChild(logo);
    card.appendChild(name);

    // Add click event listener to navigate to the map page
    card.addEventListener('click', () => {
        // Navigate to map.html, passing the clean team name as a URL parameter
        window.location.href = `${MAP_PAGE}?team=${team.clean_name}`;
    });

    return card;
}

/**
 * Initializes the team selection grid.
 */
function initTeamSelection() {
    // Check if ALL_TEAMS_DATA is defined in the global scope (from index.html script block)
    if (typeof ALL_TEAMS_DATA === 'undefined' || !Array.isArray(ALL_TEAMS_DATA)) {
        console.error("ALL_TEAMS_DATA array is not defined or is invalid.");
        return;
    }

    const grid = document.getElementById('team-selection-grid');
    if (!grid) {
        console.error("The grid container element #team-selection-grid was not found.");
        return;
    }

    // Clear any existing content and populate the grid
    grid.innerHTML = '';
    
    ALL_TEAMS_DATA.forEach(team => {
        const card = createTeamCard(team);
        grid.appendChild(card);
    });
}

// Ensure the function runs after the DOM is fully loaded
document.addEventListener('DOMContentLoaded', initTeamSelection);