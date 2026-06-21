// ===== DOM Elements =====
const UI = {
    loginScreen: document.getElementById('login-screen'),
    dashboardScreen: document.getElementById('dashboard-screen'),
    loginForm: document.getElementById('login-form'),
    citySearch: document.getElementById('city-search'),
    
    // Core Weather
    currentCity: document.getElementById('current-city'),
    currentDate: document.getElementById('current-date'),
    currentTemp: document.getElementById('current-temp'),
    currentFeels: document.getElementById('current-feels'),
    currentDesc: document.getElementById('current-desc'),
    currentIcon: document.getElementById('current-icon-container'),
    currentHumidity: document.getElementById('current-humidity'),
    currentWind: document.getElementById('current-wind'),
    currentPressure: document.getElementById('current-pressure'),
    
    // AI & ML
    suggestionList: document.getElementById('suggestion-list'),
    mlTomorrowTemp: document.getElementById('ml-tomorrow-temp'),
    mlChanceRain: document.getElementById('ml-chance-rain'),
    
    // Extras
    loadingOverlay: document.getElementById('loading-overlay'),
    forecastGrid: document.getElementById('forecast-grid'),
    favBtn: document.querySelector('.fav-btn'),
    locationChips: document.getElementById('location-chips')
};

// State
let recentCities = JSON.parse(localStorage.getItem('recentCities')) || [];
let favoriteCities = JSON.parse(localStorage.getItem('favoriteCities')) || [];
let currentCityName = '';

const API_KEY = '763fa7edcc40a429fcfe0a335567b06e';

// Chart instances
let lineChart, barChart, pieChart;

// Global Chart settings based on theme
Chart.defaults.color = 'rgba(255, 255, 255, 0.7)';
Chart.defaults.font.family = "'Inter', sans-serif";
Chart.defaults.scale.grid.color = 'rgba(255, 255, 255, 0.05)';

// ===== APPLICATION LOGIC =====

// Auth Simulation
UI.loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    UI.loginScreen.classList.remove('view-active');
    
    setTimeout(() => {
        UI.dashboardScreen.classList.add('view-active');
        
        // 1. Live Location Detection
        if ("geolocation" in navigator) {
            navigator.geolocation.getCurrentPosition((position) => {
                fetchWeatherDataByLocation(position.coords.latitude, position.coords.longitude);
            }, (error) => {
                console.warn("Geolocation denied or error, falling back to default.", error);
                fetchWeatherData('San Francisco');
            });
        } else {
            fetchWeatherData('San Francisco');
        }
    }, 500);
});

// Search Integration
UI.citySearch.addEventListener('keypress', (e) => {
    if(e.key === 'Enter') {
        const query = e.target.value.trim();
        if(query) {
            UI.citySearch.blur();
            fetchWeatherData(query);
        }
    }
});

// Manual Location Trigger
const locationBtn = document.getElementById('location-btn');
if (locationBtn) {
    locationBtn.addEventListener('click', () => {
        if ("geolocation" in navigator) {
            UI.citySearch.placeholder = "Detecting location...";
            const icon = locationBtn.querySelector('.material-icons-round');
            const originalIcon = icon.textContent;
            icon.textContent = 'hourglass_empty';
            
            navigator.geolocation.getCurrentPosition((position) => {
                fetchWeatherDataByLocation(position.coords.latitude, position.coords.longitude);
                UI.citySearch.placeholder = "Search for a city...";
                icon.textContent = originalIcon;
            }, (error) => {
                console.warn("Geolocation error:", error);
                UI.citySearch.placeholder = "Search for a city...";
                icon.textContent = originalIcon;
                
                if (error.code === error.PERMISSION_DENIED) {
                    showToastAlert("Location Blocked", "Please click the lock icon near the URL bar to allow location.");
                } else {
                    showToastAlert("Location Error", "Could not detect your exact location.");
                }
            }, { timeout: 10000 });
        } else {
            showToastAlert("Not Supported", "Your browser doesn't support live location.");
        }
    });
}

// 2. Voice Search Implementation
const voiceBtn = document.getElementById('voice-btn');
if(voiceBtn) {
    voiceBtn.addEventListener('click', () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Voice search is not supported in your browser.");
            return;
        }
        
        const recognition = new SpeechRecognition();
        recognition.lang = 'en-US';
        recognition.interimResults = false;
        
        recognition.onstart = function() {
            voiceBtn.classList.add('recording');
            voiceBtn.innerHTML = '<span class="material-icons-round" style="color: #ef4444;">mic</span>';
            UI.citySearch.placeholder = "Listening...";
        };
        
        recognition.onspeechend = function() {
            recognition.stop();
        };
        
        recognition.onresult = function(event) {
            const transcript = event.results[0][0].transcript;
            
            // Basic NLP extraction for "weather in [City]"
            let city = transcript;
            const match = transcript.match(/weather in (.+)/i) || transcript.match(/weather for (.+)/i);
            if (match && match[1]) {
                city = match[1];
            }
            // Strip trailing punctuation
            city = city.replace(/[.,!?]$/, '').trim();
            
            UI.citySearch.value = city;
            fetchWeatherData(city);
        };
        
        recognition.onerror = function(event) {
            console.error("Speech recognition error", event.error);
            UI.citySearch.placeholder = "Search for a city...";
        };

        recognition.onend = function() {
            voiceBtn.classList.remove('recording');
            voiceBtn.innerHTML = '<span class="material-icons-round">mic</span>';
            setTimeout(() => { UI.citySearch.placeholder = "Search for a city..."; }, 2000);
        };

        recognition.start();
    });
}

// 4. Light/Dark Theme Toggle
const themeBtn = document.getElementById('theme-btn');
if (themeBtn) {
    themeBtn.addEventListener('click', () => {
        document.body.classList.toggle('light-mode');
        const isLight = document.body.classList.contains('light-mode');
        
        // Update Icon
        themeBtn.innerHTML = isLight 
            ? '<span class="material-icons-round">light_mode</span>' 
            : '<span class="material-icons-round">dark_mode</span>';
            
        // Update Chart JS Global Defaults for future renders
        Chart.defaults.color = isLight ? '#334155' : 'rgba(255, 255, 255, 0.7)';
        Chart.defaults.scale.grid.color = isLight ? 'rgba(0, 0, 0, 0.1)' : 'rgba(255, 255, 255, 0.05)';
        
        // Force update existing charts
        if (lineChart) lineChart.update();
        if (barChart) barChart.update();
        if (pieChart) pieChart.update();
    });
}

// Weather details mapping using OpenWeatherMap condition codes
const getWeatherDetails = (code) => {
    let type = 'cloudy';
    let icon = 'cloud';
    let desc = 'Clear';
    let theme = 'cloudy';

    if (code >= 200 && code < 300) { desc = "Thunderstorm"; icon = "thunderstorm"; theme = "rainy"; }
    else if (code >= 300 && code < 400) { desc = "Drizzle"; icon = "water_drop"; theme = "rainy"; }
    else if (code >= 500 && code < 600) { desc = "Rain"; icon = "rainy"; theme = "rainy"; }
    else if (code >= 600 && code < 700) { desc = "Snow"; icon = "ac_unit"; theme = "snowy"; }
    else if (code >= 700 && code < 800) { desc = "Atmosphere"; icon = "foggy"; theme = "cloudy"; }
    else if (code === 800) { desc = "Clear Sky"; icon = "light_mode"; theme = "sunny"; }
    else if (code > 800) { desc = "Clouds"; icon = "cloud"; theme = "cloudy"; }

    return { desc, icon, theme };
};

// Date Formatter
const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(d);
};

// API Fetching
async function fetchWeatherData(city) {
    try {
        UI.loadingOverlay.classList.remove('hidden');

        // Fetch Current Weather
        const currentRes = await fetch(`https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`);
        if (!currentRes.ok) throw new Error("City not found");
        const currentData = await currentRes.json();
        
        // Fetch 5-day / 3-hour Forecast
        const forecastRes = await fetch(`https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`);
        const forecastData = await forecastRes.json();

        updateDashboard(currentData, forecastData);
        generateMockGlobalCities(); // Regenerate comparison chart
        
    } catch (err) {
        console.error("Failed fetching weather", err);
        alert("An error occurred fetching weather data. Please check the city name or try again later.");
    } finally {
        UI.loadingOverlay.classList.add('hidden');
    }
}

// Fetch by Location (Lat, Lon)
async function fetchWeatherDataByLocation(lat, lon) {
    try {
        UI.loadingOverlay.classList.remove('hidden');

        const currentRes = await fetch(`https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
        if (!currentRes.ok) throw new Error("Location not found");
        const currentData = await currentRes.json();
        
        const forecastRes = await fetch(`https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`);
        const forecastData = await forecastRes.json();

        updateDashboard(currentData, forecastData);
        generateMockGlobalCities();
        
    } catch (err) {
        console.error("Failed fetching weather by location", err);
        alert("An error occurred fetching weather data for your location.");
    } finally {
        UI.loadingOverlay.classList.add('hidden');
    }
}

// Update UI
function updateDashboard(currentData, forecastData) {
    const code = currentData.weather[0].id;
    const details = getWeatherDetails(code);

    // Set Theme
    document.body.setAttribute('data-theme', details.theme);

    // Update Core Panel
    UI.currentCity.textContent = `${currentData.name}, ${currentData.sys.country}`;
    
    UI.currentDate.textContent = formatDate(new Date());
    UI.currentTemp.textContent = `${Math.round(currentData.main.temp)}°`;
    UI.currentFeels.textContent = `${Math.round(currentData.main.feels_like)}°`;
    UI.currentDesc.textContent = currentData.weather[0].description;
    
    UI.currentIcon.innerHTML = `<span class="material-icons-round huge-icon">${details.icon}</span>`;
    
    UI.currentHumidity.textContent = `${currentData.main.humidity}%`;
    UI.currentWind.textContent = `${currentData.wind.speed} m/s`;
    UI.currentPressure.textContent = `${currentData.main.pressure} hPa`;

    // Process forecast data to get daily summaries
    const dailyForecasts = processForecastData(forecastData.list);

    // Make ML Predictions
    runMLPredictions(currentData, forecastData.list);

    // Smart Recommendations
    generateAISuggestions(currentData, forecastData.list);

    // Update charts
    updateCharts(dailyForecasts, forecastData.list);
    
    // Update Daily grid
    updateForecastGrid(dailyForecasts);
    
    // State updates
    currentCityName = currentData.name;
    updateRecentCities(currentCityName);
    renderLocationChips();
    updateFavoriteButtonUI();
}

function updateFavoriteButtonUI() {
    if(!UI.favBtn) return;
    const icon = UI.favBtn.querySelector('.material-icons-round');
    if (favoriteCities.includes(currentCityName)) {
        icon.textContent = 'favorite';
        icon.style.color = '#fb7185';
    } else {
        icon.textContent = 'favorite_border';
        icon.style.color = 'inherit';
    }
}

if(UI.favBtn) {
    UI.favBtn.addEventListener('click', () => {
        if(!currentCityName || currentCityName === 'Select a City') return;
        
        if(favoriteCities.includes(currentCityName)) {
            favoriteCities = favoriteCities.filter(c => c !== currentCityName);
        } else {
            favoriteCities.push(currentCityName);
        }
        localStorage.setItem('favoriteCities', JSON.stringify(favoriteCities));
        updateFavoriteButtonUI();
        renderLocationChips();
    });
}

function updateRecentCities(city) {
    if(city === 'Select a City') return;
    // Remove if exists to push to front
    recentCities = recentCities.filter(c => c !== city);
    recentCities.unshift(city);
    // Keep max 5 recent cities
    if(recentCities.length > 5) recentCities.pop();
    localStorage.setItem('recentCities', JSON.stringify(recentCities));
}

function renderLocationChips() {
    if(!UI.locationChips) return;
    
    let html = '';
    
    // Render Favorites first
    favoriteCities.forEach(city => {
        html += `<div class="location-chip" onclick="fetchWeatherData('${city}')" title="Saved Favorite">
            <span class="material-icons-round" style="color: #fb7185; font-size: 14px;">favorite</span>
            ${city}
        </div>`;
    });
    
    // Render Recents (exclude ones that are already favorites)
    recentCities.forEach(city => {
        if(!favoriteCities.includes(city)) {
            html += `<div class="location-chip" onclick="fetchWeatherData('${city}')" title="Recent Search">
                <span class="material-icons-round" style="font-size: 14px; opacity: 0.7;">history</span>
                ${city}
            </div>`;
        }
    });
    
    if(html === '') {
        html = '<span class="chip-placeholder">No saved locations yet. Search or favorite a city!</span>';
    }
    
    UI.locationChips.innerHTML = html;
}

// Data Processing
function processForecastData(forecastList) {
    // Group by date
    const dailyData = {};
    forecastList.forEach(item => {
        const date = item.dt_txt.split(' ')[0];
        if(!dailyData[date]) {
            dailyData[date] = { temp_max: -Infinity, temp_min: Infinity, codes: [] };
        }
        if(item.main.temp_max > dailyData[date].temp_max) dailyData[date].temp_max = item.main.temp_max;
        if(item.main.temp_min < dailyData[date].temp_min) dailyData[date].temp_min = item.main.temp_min;
        dailyData[date].codes.push(item.weather[0].id);
    });

    const dates = Object.keys(dailyData).sort().slice(0, 5); // next 5 days
    
    return dates.map(date => {
        // Find most frequent weather code for the day
        const codes = dailyData[date].codes;
        const mainCode = codes.sort((a,b) => codes.filter(v => v===a).length - codes.filter(v => v===b).length).pop();
        
        return {
            date: date,
            temp_max: dailyData[date].temp_max,
            temp_min: dailyData[date].temp_min,
            code: mainCode
        };
    });
}

// ----------------------------------------------------
// ML Predictions: Average-Based Models
// ----------------------------------------------------
function runMLPredictions(currentData, forecastList) {
    // Get the next 24 hours of forecast points (usually 8 periods of 3 hours)
    const next24h = forecastList.slice(0, 8);
    
    // Estimate Tomorrow's Temperature using a simple average-based model (SMA)
    // Formula: Temp_Tomorrow ≈ (CurrentTemp + Average(Next_24h_Temperatures)) / 2
    let sumTemp = 0;
    let rainCount = 0;

    next24h.forEach(item => {
        sumTemp += item.main.temp;
        
        // Count as "rain" if weather code is in the 200, 300, or 500 range
        if (item.weather[0].id >= 200 && item.weather[0].id < 600) {
            rainCount++;
        }
    });

    const avgNext24hTemp = sumTemp / next24h.length;
    // Weighted model blending current with near-term trend
    const estTomorrowTemp = (currentData.main.temp * 0.4) + (avgNext24hTemp * 0.6);

    // Estimate Chance of Rain based on average occurrences in near-term model
    // Historical/Recent trends simulated by mixing current state + forecast probability
    const isCurrentlyRaining = currentData.weather[0].id >= 200 && currentData.weather[0].id < 600;
    let chanceOfRain = (rainCount / next24h.length) * 100;
    
    // Add bias if currently raining
    if(isCurrentlyRaining) chanceOfRain = Math.min(100, chanceOfRain + 20);

    // Render results
    UI.mlTomorrowTemp.textContent = `${estTomorrowTemp.toFixed(1)}°C`;
    UI.mlChanceRain.textContent = `${Math.round(chanceOfRain)}%`;
}

// ----------------------------------------------------
// Smart Recommendation System
// ----------------------------------------------------
function generateAISuggestions(current, forecastList) {
    const temp = current.main.temp;
    const humidity = current.main.humidity;
    const wind = current.wind.speed;
    const isRaining = current.weather[0].id >= 200 && current.weather[0].id < 600;

    // Check for continuous rain in the next 24 hours (8 periods)
    let continuousRainIntervals = 0;
    forecastList.slice(0, 8).forEach(item => {
        if (item.weather[0].id >= 200 && item.weather[0].id < 600) {
            continuousRainIntervals++;
        }
    });

    const hasContinuousRain = continuousRainIntervals >= 3;

    let suggestions = [];

    // Rule 1: High Humidity and High Temperature
    if (temp > 30 && humidity > 70) {
        suggestions.push("<strong>Heat & Humidity Alert:</strong> High temperature combined with high humidity. It is strongly recommended to stay indoors in a cool environment.");
    } else if (temp > 35) {
        suggestions.push("<strong>Extreme Heat Alert:</strong> Hydration is critical. Limit outdoor activities to early morning or late evening.");
    } else if (temp < 5) {
        suggestions.push("Freezing conditions. Wear heavy winter layers, gloves, and a beanie to prevent heat loss.");
    }

    // Rule 2: Continuous or Repeated Rain Detection
    if (hasContinuousRain || isRaining) {
        suggestions.push("<strong>Precipitation Pattern Detected:</strong> Continuous rain expected. Recommend carrying a raincoat or umbrella regularly throughout the day.");
    }

    // Rule 3: High Wind Alert
    if (wind > 15) { // 15 m/s is quite windy
        suggestions.push("<strong>High Winds:</strong> Exercise caution when driving and secure loose outdoor objects.");
    }

    // Rule 4: Mild / Optimal Weather combination
    if (temp > 15 && temp < 25 && humidity < 60 && !isRaining && wind < 5) {
        suggestions.push("<strong>Optimal Conditions:</strong> The weather patterns suggest an excellent day for outdoor activities.");
    }

    // Default fallback
    if (suggestions.length === 0) {
        suggestions.push("Predictive analytics show stable conditions. Proceed with your regular daily routines.");
    }

    // Render logic
    UI.suggestionList.innerHTML = suggestions.map(text => `<li>${text}</li>`).join('');

    // 3. Weather Alert Notification Trigger
    const desc = current.weather[0].description.toLowerCase();
    
    // 🌧️ Rain → “Carry an umbrella”
    // ☀️ High Temperature → “Stay hydrated”
    // 🌩️ Storm Alert → “Avoid outdoor travel”
    // ❄️ Cold Weather → “Wear warm clothes”
    
    if (temp > 35) {
        showToastAlert("High Temperature", "Stay hydrated");
    } else if (temp < 10) {
        showToastAlert("Cold Weather", "Wear warm clothes");
    } else if (wind > 20 || desc.includes('storm') || current.weather[0].id < 300) {
        showToastAlert("Storm Alert", "Avoid outdoor travel");
    } else if (desc.includes('rain') || desc.includes('drizzle') || isRaining) {
        showToastAlert("Rain Expected", "Carry an umbrella");
    }
}

// Visualizations (Chart.js)
function updateCharts(dailyForecasts, forecastList) {
    const dates = dailyForecasts.map(d => formatDate(d.date));
    const maxTemps = dailyForecasts.map(d => d.temp_max);
    const minTemps = dailyForecasts.map(d => d.temp_min);

    // Line Chart: 5-Day Trend
    if (lineChart) lineChart.destroy();
    const ctxLine = document.getElementById('lineChart').getContext('2d');
    lineChart = new Chart(ctxLine, {
        type: 'line',
        data: {
            labels: dates,
            datasets: [
                {
                    label: 'High (°C)',
                    data: maxTemps,
                    borderColor: '#f87171',
                    backgroundColor: 'rgba(248, 113, 113, 0.2)',
                    tension: 0.4,
                    fill: true
                },
                {
                    label: 'Low (°C)',
                    data: minTemps,
                    borderColor: '#60a5fa',
                    backgroundColor: 'rgba(96, 165, 250, 0.2)',
                    tension: 0.4,
                    fill: true
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'top' } }
        }
    });

    // Pie Chart: Distribution over the week
    let conditionCounts = { 'Clear': 0, 'Cloudy': 0, 'Rain/Drizzle': 0, 'Snow': 0 };
    dailyForecasts.forEach(d => {
        if(d.code === 800) conditionCounts['Clear']++;
        else if(d.code > 800) conditionCounts['Cloudy']++;
        else if(d.code >= 200 && d.code < 600) conditionCounts['Rain/Drizzle']++;
        else conditionCounts['Snow']++;
    });

    if (pieChart) pieChart.destroy();
    const ctxPie = document.getElementById('pieChart').getContext('2d');
    pieChart = new Chart(ctxPie, {
        type: 'doughnut',
        data: {
            labels: Object.keys(conditionCounts),
            datasets: [{
                data: Object.values(conditionCounts),
                backgroundColor: ['#fbbf24', '#94a3b8', '#3b82f6', '#e2e8f0'],
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: { legend: { position: 'right' } }
        }
    });
}

function generateMockGlobalCities() {
    const cities = ['New York', 'London', 'Tokyo', 'Sydney', 'Cairo'];
    const randomTemps = cities.map(() => Math.floor(Math.random() * 30) + 5);

    if (barChart) barChart.destroy();
    const ctxBar = document.getElementById('barChart').getContext('2d');
    barChart = new Chart(ctxBar, {
        type: 'bar',
        data: {
            labels: cities,
            datasets: [{
                label: 'Current Temp (°C)',
                data: randomTemps,
                backgroundColor: 'rgba(168, 85, 247, 0.7)',
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false
        }
    });
}

function updateForecastGrid(dailyForecasts) {
    let gridHTML = '';
    
    dailyForecasts.forEach((dayData) => {
        const details = getWeatherDetails(dayData.code);
        const dayName = new Intl.DateTimeFormat('en-US', { weekday: 'short' }).format(new Date(dayData.date));
        
        gridHTML += `
            <div class="forecast-item" title="${details.desc}">
                <span class="forecast-day">${dayName}</span>
                <span class="forecast-icon"><span class="material-icons-round">${details.icon}</span></span>
                <div class="forecast-temps">
                    <span class="temp-max">${Math.round(dayData.temp_max)}°</span>
                    <span class="temp-min">${Math.round(dayData.temp_min)}°</span>
                </div>
            </div>
        `;
    });
    
    UI.forecastGrid.innerHTML = gridHTML;
}

// Toast Notification System
function showToastAlert(title, message) {
    const toastContainer = document.getElementById('toast-container');
    if (!toastContainer) return;
    
    const toast = document.createElement('div');
    toast.className = 'toast';
    
    // Add small delay for entrance animation
    setTimeout(() => { toast.classList.add('show'); }, 50);
    
    toast.innerHTML = `
        <span class="material-icons-round">warning_amber</span>
        <div class="toast-content">
            <h4>${title}</h4>
            <p>${message}</p>
        </div>
    `;
    
    toastContainer.appendChild(toast);
    
    // Auto-remove after 6 seconds
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400); // Wait for transition
    }, 6000);
}
