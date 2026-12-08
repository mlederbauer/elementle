const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const stats = require('../js/stats.js');

function createStorage(initial = {}) {
    const values = new Map(Object.entries(initial));
    return {
        getItem(key) { return values.has(key) ? values.get(key) : null; },
        setItem(key, value) { values.set(key, String(value)); }
    };
}

test('migrates older statistics without losing totals or assuming an undated streak', () => {
    const storage = createStorage({
        'elementle-stats': JSON.stringify({
            played: 7,
            won: 5,
            currentStreak: 3,
            maxStreak: 4,
            distribution: [1, 2, 1, 1, 0, 0]
        })
    });

    assert.deepEqual(stats.load(storage), {
        played: 7,
        won: 5,
        currentStreak: 0,
        maxStreak: 4,
        lastPlayedDate: '',
        distribution: [1, 2, 1, 1, 0, 0],
        bonuses: {
            bonus1: { correct: 0, completed: 0, total: 0 },
            bonus2: { correct: 0, completed: 0, total: 0 },
            bonus3: { correct: 0, completed: 0, total: 0 }
        },
        recordedBonusDays: {}
    });
});

test('uses the last verifiable legacy win to start a dated streak', () => {
    const storage = createStorage({
        'elementle-stats': JSON.stringify({ played: 20, won: 18, currentStreak: 8, maxStreak: 12 }),
        'elementle-daily-progress-v1': JSON.stringify({
            date: '30/08/2026', rounds: { main: { completed: true, won: true } }
        }),
        'elementle-share-progress': JSON.stringify({ date: '31/08/2026', main: { won: true } })
    });

    const migrated = stats.load(storage, new Date('2026-09-01T23:59:59Z'));
    assert.equal(migrated.currentStreak, 1);
    assert.equal(migrated.lastPlayedDate, '2026-08-31');
    storage.setItem('elementle-share-progress', JSON.stringify({ date: '01/09/2026' }));
    const next = stats.recordMain(storage, true, 3, '01/09/2026');
    assert.equal(next.played, 21);
    assert.equal(next.currentStreak, 2);
    assert.equal(next.maxStreak, 12);
});

test('records main wins, losses, streaks, and guess distribution locally', () => {
    const storage = createStorage();

    stats.recordMain(storage, true, 2, '31/08/2026');
    stats.recordMain(storage, true, 6, '01/09/2026');
    const afterLoss = stats.recordMain(storage, false, 6, '02/09/2026');

    assert.deepEqual(afterLoss.distribution, [0, 1, 0, 0, 0, 1]);
    assert.equal(afterLoss.played, 3);
    assert.equal(afterLoss.won, 2);
    assert.equal(afterLoss.currentStreak, 0);
    assert.equal(afterLoss.maxStreak, 2);
});

test('resets the current streak at UTC midnight after a missed day and preserves totals', () => {
    const storage = createStorage();
    stats.recordMain(storage, true, 2, '2026-12-06');
    stats.recordMain(storage, true, 3, '2026-12-07');

    assert.equal(stats.getCurrentStreak(storage, new Date('2026-12-08T23:59:59Z')), 2);
    const expired = stats.load(storage, new Date('2026-12-09T00:00:00Z'));
    assert.equal(expired.currentStreak, 0);
    assert.equal(expired.played, 2);
    assert.equal(expired.maxStreak, 2);

    const afterWin = stats.recordMain(storage, true, 4, '09/12/2026');
    const afterDuplicate = stats.recordMain(storage, true, 1, '2026-12-09');
    assert.equal(afterWin.currentStreak, 1);
    assert.equal(afterWin.played, 3);
    assert.equal(afterWin.maxStreak, 2);
    assert.deepEqual(afterDuplicate, afterWin);
});

test('records each completed bonus round only once for a date', () => {
    const storage = createStorage();

    stats.recordBonus(storage, '01/09/2026', 'bonus1', 3);
    stats.recordBonus(storage, '01/09/2026', 'bonus1', 3);
    stats.recordBonus(storage, '01/09/2026', 'bonus2', 1);
    stats.recordBonus(storage, '02/09/2026', 'bonus1', 2);

    const loaded = stats.load(storage);
    assert.deepEqual(loaded.bonuses, {
        bonus1: { correct: 5, completed: 2, total: 2 },
        bonus2: { correct: 1, completed: 1, total: 1 },
        bonus3: { correct: 0, completed: 0, total: 0 }
    });
});

test('ignores invalid bonus round and result values', () => {
    const storage = createStorage();

    stats.recordBonus(storage, '01/09/2026', 'unknown', 4);
    stats.recordBonus(storage, '', 'bonus1', 4);
    stats.recordBonus(storage, '01/09/2026', 'bonus3', -1);

    assert.deepEqual(stats.load(storage).bonuses, {
        bonus1: { correct: 0, completed: 0, total: 0 },
        bonus2: { correct: 0, completed: 0, total: 0 },
        bonus3: { correct: 0, completed: 1, total: 1 }
    });
});

function createElement() {
    const classes = new Set();
    return {
        textContent: '',
        innerHTML: '',
        style: {},
        children: [],
        classList: {
            add(...names) { names.forEach(name => classes.add(name)); },
            contains(name) { return classes.has(name); }
        },
        appendChild(child) { this.children.push(child); return child; },
        append(...children) { children.forEach(child => this.appendChild(child)); }
    };
}

function createMainGameContext(storage, savedProgress) {
    const elements = Object.fromEntries([
        'guessInput', 'guessButton', 'statPlayed', 'statWinPct', 'statStreak',
        'statMaxStreak', 'statsBars', 'bonusStats', 'statsModal', 'attempts'
    ].map(id => [id, createElement()]));
    const context = vm.createContext({
        console,
        localStorage: storage,
        document: {
            addEventListener() {},
            getElementById(id) { return elements[id] || (elements[id] = createElement()); },
            createElement
        },
        window: {
            ElementleStats: stats,
            GameProgress: { get() { return savedProgress || null; }, save() {} }
        },
        DailyPuzzle: { startGame: () => '01/09/2026' },
        ElementleShare: { showShareControls() {} }
    });
    vm.runInContext(fs.readFileSync('js/script.js', 'utf8'), context);
    vm.runInContext(`
        disableGuessInput = () => {};
        saveGameResultToLocalStorage = () => {};
        showBonusPageIcon = () => {};
        saveMainProgress = () => {};
        displayMessage = () => {};
    `, context);
    return { context, elements };
}

test('a new main-game completion records the UTC puzzle date', () => {
    const storage = createStorage();
    stats.recordBonus(storage, '01/09/2026', 'bonus1', 2);
    const { context, elements } = createMainGameContext(storage);

    vm.runInContext('endGame(true, 2);', context);

    assert.equal(elements.statsModal.classList.contains('open'), false);
    const recorded = stats.load(storage);
    assert.equal(recorded.played, 1);
    assert.equal(recorded.lastPlayedDate, '2026-09-01');
});

test('restoring a completed main game neither records statistics nor opens the modal', () => {
    const storage = createStorage();
    const { context, elements } = createMainGameContext(storage, {
        guesses: [], attempts: 6, completed: true, won: true
    });

    vm.runInContext("restoreMainProgress('01/09/2026');", context);

    assert.equal(stats.load(storage).played, 0);
    assert.equal(elements.statsModal.classList.contains('open'), false);
});
