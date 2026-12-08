(function (root) {
    const DAY_MS = 86_400_000;
    const START_DATE = Date.UTC(2024, 0, 1);
    const dataUrl = root && new URL('../data/', root.document.currentScript.src);
    const pageDate = getUtcDate();
    let reloading = false;

    function getUtcDate(now = new Date()) {
        return now.toISOString().slice(0, 10);
    }

    function formatDate(isoDate) {
        return isoDate.split('-').reverse().join('/');
    }

    function shuffleElements(elements, seed) {
        const order = elements.slice();
        let state = seed;
        // Seeded Fisher–Yates shuffle. Keep the Mulberry32 draws in sync with daily_selection.py.
        for (let index = order.length - 1; index > 0; index--) {
            state = (state + 0x6D2B79F5) | 0;
            let mixed = Math.imul(state ^ (state >>> 15), state | 1);
            mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
            const draw = ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
            const swapIndex = Math.floor(draw * (index + 1));
            [order[index], order[swapIndex]] = [order[swapIndex], order[index]];
        }
        return order;
    }

    function getDailyElement(elements, isoDate) {
        const dayIndex = (Date.parse(isoDate) - START_DATE) / DAY_MS;
        const cycle = Math.floor(dayIndex / elements.length);
        const position = dayIndex - cycle * elements.length;
        const order = shuffleElements(elements, cycle);
        // Swapping the first two picks prevents a repeat across cycles and leaves the last pick intact.
        if (position < 2 && order[0] === shuffleElements(elements, cycle - 1).at(-1)) {
            return order[1 - position];
        }
        return order[position];
    }

    function getGameElement(elements) {
        const date = formatDate(pageDate);
        const saved = root.GameProgress?.get(date, 'main');
        const storage = root.localStorage;
        // Keep games started under the previous selector playable for the rest of their UTC day.
        const name = saved?.element || (saved?.guesses?.length && storage.getItem('elementle-gameDate') === date
            ? storage.getItem('selectedElement') : null);
        return elements.find(element => element.Element === name) || getDailyElement(elements, pageDate);
    }

    async function loadElements() {
        const response = await root.fetch(new URL('elements_simple.json', dataUrl));
        if (!response.ok) throw new Error('Could not load the periodic table.');
        return response.json();
    }

    async function loadQuiz(elements, target) {
        const url = new URL('daily_element.json', dataUrl);
        url.searchParams.set('date', pageDate);
        try {
            const response = await root.fetch(url, { cache: 'no-store' });
            if (response.ok) {
                const daily = await response.json();
                if (daily.date === pageDate && daily.element === target.Element
                    && Array.isArray(daily.quiz) && daily.quiz.length >= 2) {
                    return daily.quiz;
                }
            }
        } catch (e) { /* the periodic table also supplies a quiz */ }
        return getFallbackQuiz(elements, target);
    }

    function getFallbackQuiz(elements, target) {
        const isFirst = target.AtomicNumber === 1;
        const neighbor = isFirst ? 2 : target.AtomicNumber - 1;
        const firstOption = Math.max(0, Math.min(neighbor - 1 - target.AtomicNumber % 4, elements.length - 4));
        const nearInMass = elements
            .filter(element => element !== target)
            .map(element => ({ element, difference: Math.abs(element.AtomicMass - target.AtomicMass) }))
            .sort((a, b) => a.difference - b.difference);
        const closest = nearInMass[0];
        const massOptions = [closest, ...nearInMass.filter(item => item.difference > closest.difference).slice(0, 3)]
            .map(item => item.element)
            .sort((a, b) => a.AtomicNumber - b.AtomicNumber);
        const options = list => list.map(({ Element }) => ({ text: Element, element: Element }));

        return [
            {
                question: `Which element comes immediately ${isFirst ? 'after' : 'before'} ${target.Element} in the periodic table?`,
                options: options(elements.slice(firstOption, firstOption + 4)),
                correct: elements[neighbor - 1].Element,
                type: 'periodic_order'
            },
            {
                question: `Which of these elements is closest in atomic mass to ${target.Element}?`,
                options: options(massOptions),
                correct: closest.element.Element,
                type: 'relative_atomic_mass'
            }
        ];
    }

    function isCurrentDay() {
        if (getUtcDate() === pageDate) return true;
        if (!reloading) {
            reloading = true;
            if (/\/bonus\/bonuspage_[123]\.html$/.test(root.location.pathname)) {
                root.location.replace(new URL('../index.html', root.location.href));
            } else {
                root.location.reload();
            }
        }
        return false;
    }

    function watchMidnight() {
        if (isCurrentDay()) {
            root.setTimeout(watchMidnight, DAY_MS - Date.now() % DAY_MS);
        }
    }

    function startGame() {
        // Migrate older stats while the previous day's saved result is still available.
        root.ElementleStats?.load(root.localStorage);
        return formatDate(pageDate);
    }

    const api = {
        getUtcDate, formatDate, getDailyElement, getGameElement, loadElements,
        loadQuiz, getFallbackQuiz, isCurrentDay, startGame
    };
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) {
        root.DailyPuzzle = api;
        root.addEventListener('focus', isCurrentDay);
        root.addEventListener('pageshow', isCurrentDay);
        root.document.addEventListener('visibilitychange', isCurrentDay);
        watchMidnight();
    }
})(typeof window !== 'undefined' ? window : null);
