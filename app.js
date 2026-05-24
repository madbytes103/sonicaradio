// ============================================================
// SONIQ NEON RADIO - All-in-one bundle for static deployment
// ============================================================

// --- Constants ---
const PLAYER_STATES = {
    STOPPED: 'STOPPED',
    CONNECTING: 'CONNECTING',
    PLAYING: 'PLAYING',
    ERROR: 'ERROR'
};

// --- Stations Config ---
const STATIONS = {
    ROCK: {
        id: 'rock',
        name: 'Indie Pop Rocks!',
        url: 'https://ice2.somafm.com/indiepop-128-mp3',
        description: 'New and classic indie pop-rock.'
    },
    ELECTRONICA: {
        id: 'electronica',
        name: 'Groove Salad',
        url: 'https://ice6.somafm.com/groovesalad-256-mp3',
        description: 'A nicely chilled plate of ambient beats.'
    },
    BLUES: {
        id: 'blues',
        name: 'Blues Corner',
        url: 'https://ice6.somafm.com/thetrip-128-mp3',
        description: 'Music for a mellow trip.'
    },
    DECADES: {
        id: 'decades',
        name: '80s Underground',
        url: 'https://ice6.somafm.com/u80s-128-mp3',
        description: 'The premier classic alternative station.'
    }
};

// --- Player (State Management) ---
class Player {
    constructor() {
        this.currentState = PLAYER_STATES.STOPPED;
        this.currentStation = null;
        this.volume = 0.8;
        this.listeners = new Map();
    }

    on(event, callback) {
        if (!this.listeners.has(event)) this.listeners.set(event, []);
        this.listeners.get(event).push(callback);
    }

    emit(event, data) {
        if (this.listeners.has(event)) {
            this.listeners.get(event).forEach(cb => cb(data));
        }
    }

    setState(state) {
        if (this.currentState !== state) {
            this.currentState = state;
            this.emit('state_change', state);
        }
    }

    setStation(station) {
        this.currentStation = station;
        this.emit('station_change', station);
    }

    setVolume(value) {
        this.volume = Math.max(0, Math.min(1, parseFloat(value)));
        this.emit('volume_change', this.volume);
    }
}

// --- StreamHandler (Audio Layer) ---
class StreamHandler {
    constructor(player) {
        this.player = player;
        this.audio = new Audio();
        this.audio.preload = 'none';
        this.setupEventListeners();
    }

    setupEventListeners() {
        this.audio.onplaying = () => {
            console.log('Stream: Playing');
            this.player.setState(PLAYER_STATES.PLAYING);
        };

        this.audio.onwaiting = () => {
            this.player.setState(PLAYER_STATES.CONNECTING);
        };

        this.audio.onloadstart = () => {
            this.player.setState(PLAYER_STATES.CONNECTING);
        };

        this.audio.onerror = (e) => {
            console.error('Stream error:', this.audio.error);
            this.player.setState(PLAYER_STATES.ERROR);
        };
    }

    play(url) {
        if (!url) return;
        console.log('Playing:', url);
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
        this.audio.src = url;
        this.audio.volume = this.player.volume;

        const promise = this.audio.play();
        if (promise !== undefined) {
            promise.catch(err => {
                console.error('Playback failed:', err);
                this.player.setState(PLAYER_STATES.ERROR);
            });
        }
    }

    stop() {
        this.audio.pause();
        this.audio.removeAttribute('src');
        this.audio.load();
        this.player.setState(PLAYER_STATES.STOPPED);
    }

    setVolume(value) {
        this.audio.volume = value;
    }
}

// --- App Controller (UI) ---
class App {
    constructor() {
        this.player = new Player();
        this.stream = new StreamHandler(this.player);
        this.metadataInterval = null;

        this.cacheDOM();
        this.bindEvents();
        this.init();
    }

    cacheDOM() {
        this.btnPlay = document.getElementById('btn-play');
        this.btnStop = document.getElementById('btn-stop');
        this.statusLabel = document.querySelector('#connection-status .label');
        this.stationTitle = document.getElementById('station-title');
        this.stationSubtitle = document.getElementById('station-subtitle');
        this.genreItems = document.querySelectorAll('.nav-item');
        this.volumeSlider = document.getElementById('volume-slider');
        this.currentTrack = document.getElementById('current-track');
        this.currentArtist = document.getElementById('current-artist');
        this.appBody = document.body;
    }

    bindEvents() {
        this.btnPlay.onclick = () => this.stream.play(this.player.currentStation.url);
        this.btnStop.onclick = () => this.stream.stop();

        this.genreItems.forEach(item => {
            item.onclick = () => this.handleGenreChange(item.dataset.genre);
        });

        this.volumeSlider.oninput = (e) => this.player.setVolume(e.target.value);

        this.player.on('state_change', (state) => this.handleStateChange(state));
        this.player.on('station_change', (station) => this.updateUIStation(station));
        this.player.on('volume_change', (vol) => this.stream.setVolume(vol));
    }

    init() {
        this.handleGenreChange('ROCK');
        this.player.setVolume(0.8);
        this.volumeSlider.value = 0.8;
    }

    handleGenreChange(genreKey) {
        const station = STATIONS[genreKey];
        if (!station) return;
        this.genreItems.forEach(item => item.classList.toggle('active', item.dataset.genre === genreKey));
        const wasPlaying = this.player.currentState === PLAYER_STATES.PLAYING;
        this.player.setStation(station);
        if (wasPlaying) this.stream.play(station.url);
    }

    handleStateChange(state) {
        const isPlaying = state === PLAYER_STATES.PLAYING;
        const isConnecting = state === PLAYER_STATES.CONNECTING;

        const texts = {
            [PLAYER_STATES.STOPPED]: 'Ready',
            [PLAYER_STATES.CONNECTING]: 'Sync...',
            [PLAYER_STATES.PLAYING]: 'Online',
            [PLAYER_STATES.ERROR]: 'Error'
        };
        this.statusLabel.textContent = texts[state] || 'Idle';

        this.appBody.classList.remove('playing', 'connecting', 'error');
        if (isPlaying) this.appBody.classList.add('playing');
        if (isConnecting) this.appBody.classList.add('connecting');
        if (state === PLAYER_STATES.ERROR) this.appBody.classList.add('error');

        if (isPlaying) this.startMetadataPolling();
        else this.stopMetadataPolling();
    }

    updateUIStation(station) {
        this.stationTitle.textContent = station.name;
        this.stationSubtitle.textContent = station.description;
        this.currentTrack.textContent = 'Sintonizando...';
        this.currentArtist.textContent = station.name;
    }

    startMetadataPolling() {
        this.stopMetadataPolling();
        this.updateMetadata();
        this.metadataInterval = setInterval(() => this.updateMetadata(), 15000);
    }

    stopMetadataPolling() {
        if (this.metadataInterval) clearInterval(this.metadataInterval);
    }

    async updateMetadata() {
        const station = this.player.currentStation;
        if (!station) return;

        const apiMap = {
            'rock': 'indiepop',
            'electronica': 'groovesalad',
            'decades': 'u80s',
            'blues': 'thetrip'
        };

        const apiKey = apiMap[station.id];
        if (!apiKey) return;

        try {
            const response = await fetch(`https://somafm.com/songs/${apiKey}.json`);
            const data = await response.json();
            if (data && data.songs && data.songs.length > 0) {
                const latest = data.songs[0];
                this.currentTrack.textContent = latest.title || 'Unknown Title';
                this.currentArtist.textContent = latest.artist || 'Unknown Artist';
            }
        } catch (error) {
            console.warn('Metadata fetch failed:', error);
        }
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new App();
});
