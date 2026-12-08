const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const elements = require('../data/elements_simple.json');
const source = fs.readFileSync(require.resolve('../js/daily_puzzle'), 'utf8');

const beforeMidnight = '2026-12-08T23:59:59.500Z';
const midnight = '2026-12-09T00:00:00.000Z';

function openPage(pathname, instant) {
    let now = Date.parse(instant);
    let timer;
    const events = {};
    const navigations = [];

    class Clock extends Date {
        constructor() { super(now); }
        static now() { return now; }
    }

    const window = {
        location: {
            pathname,
            href: `https://elementle.test${pathname}`,
            reload: () => navigations.push(pathname),
            replace: url => navigations.push(url.pathname)
        },
        document: {
            currentScript: { src: 'https://elementle.test/js/daily_puzzle.js' },
            addEventListener: (type, listener) => { events[type] = listener; }
        },
        addEventListener: (type, listener) => { events[type] = listener; },
        setTimeout: (callback, delay) => { timer = { callback, delay }; }
    };

    vm.runInNewContext(source, { window, URL, Date: Clock });
    return {
        window,
        timer,
        events,
        navigations,
        setTime: instant => { now = Date.parse(instant); }
    };
}

test('a main game left open reloads at midnight UTC', () => {
    const page = openPage('/index.html', beforeMidnight);
    assert.equal(page.window.DailyPuzzle.startGame(), '08/12/2026');
    assert.equal(page.timer.delay, 500);

    page.setTime(midnight);
    page.timer.callback();
    page.events.focus();
    assert.deepEqual(page.navigations, ['/index.html']);
});

test('returning to a sleeping bonus tab after midnight opens the main game', () => {
    const page = openPage('/bonus/bonuspage_2.html', beforeMidnight);
    page.setTime(midnight);
    page.events.visibilitychange();
    assert.deepEqual(page.navigations, ['/index.html']);
});

test('a saved legacy puzzle is preserved only on its own UTC date', () => {
    const legacyStorage = new Map([
        ['selectedElement', 'Hydrogen'],
        ['elementle-gameDate', '08/12/2026']
    ]);
    for (const instant of [beforeMidnight, midnight]) {
        const { window } = openPage('/index.html', instant);
        window.localStorage = { getItem: key => legacyStorage.get(key) };
        window.GameProgress = { get: date => date === '08/12/2026' ? { guesses: ['Helium'] } : null };
        const daily = window.DailyPuzzle;
        const expected = instant === beforeMidnight
            ? 'Hydrogen' : daily.getDailyElement(elements, '2026-12-09').Element;
        assert.equal(daily.getGameElement(elements).Element, expected);
    }
});

test('a stale trivia payload yields a playable quiz for the current UTC puzzle', async () => {
    const { window } = openPage('/bonus/bonuspage_3.html', midnight);
    const daily = window.DailyPuzzle;
    const today = daily.getGameElement(elements);
    const yesterday = daily.getDailyElement(elements, '2026-12-08');
    assert.notEqual(today.Element, yesterday.Element);

    let payload = { date: '2026-12-08', element: yesterday.Element, quiz: ['old question', 'old question'] };
    window.fetch = async () => ({ ok: true, json: async () => payload });
    const quiz = await daily.loadQuiz(elements, today);
    assert.equal(quiz.length, 2);
    for (const question of quiz) {
        assert.match(question.question, new RegExp(today.Element));
        assert.equal(new Set(question.options.map(option => option.text)).size, 4);
        assert.equal(question.options.filter(option => option.text === question.correct).length, 1);
    }

    payload = { date: '2026-12-09', element: today.Element, quiz };
    assert.equal(await daily.loadQuiz(elements, today), quiz);
});
