(function (root, factory) {
    const stats = typeof module !== 'undefined' && module.exports ? require('./stats.js') : null;
    const api = factory(root, stats);
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.ElementleShare = api;
})(typeof window !== 'undefined' ? window : null, function (root, stats) {
    const MAX_ATTEMPTS = 6;
    const SHARE_PROGRESS_KEY = 'elementle-share-progress';
    const GREEN_SQUARE = '🟩';
    const BLACK_SQUARE = '⬛';

    function buildSecretRow(guessedData, selectedData) {
        const distance = Math.abs(guessedData.Period - selectedData.Period)
            + Math.abs(guessedData.Group - selectedData.Group);
        const percentage = Math.max(0, 100 - 4 * distance);
        return Array.from({ length: 5 }, (_, index) =>
            percentage >= (index + 1) * 20 ? GREEN_SQUARE : BLACK_SQUARE
        ).join('');
    }

    function normalizeSecretRow(row) {
        return Array.from(typeof row === 'string' ? row : '')
            .slice(0, 5)
            .map(square => square === GREEN_SQUARE ? GREEN_SQUARE : BLACK_SQUARE)
            .concat(Array(5).fill(BLACK_SQUARE))
            .slice(0, 5)
            .join('');
    }

    function buildBonusProgressLines(progress) {
        const triviaEmoji = {
            recycling_rate: '♻️', price_per_kg: '💰', discovery_year: '📅', abundance_crust: '🪨',
            discoverers: '🧑‍🔬', geochemical_class: '🧪', top_3_producers: '🌍', melting_point: '🌡️',
            boiling_point: '🌡️', density: '🧱', electronegativity_pauling: '⚡', atomic_radius: '📏',
            periodic_order: '🔢', relative_atomic_mass: '⚖️'
        };
        const neighbors = progress?.bonus1?.completed
            && progress.bonus1.guessed === progress.bonus1.total ? 1 : 0;
        const mass = progress?.bonus2?.won ? 1 : 0;
        const trivia = Array.isArray(progress?.bonus3?.results)
            ? progress.bonus3.results.map((correct, index) =>
                correct ? (triviaEmoji[progress.bonus3.types?.[index]] || '') : '').join('')
            : '';
        return ['🏘️'.repeat(neighbors), '⚖️'.repeat(mass), trivia].filter(Boolean);
    }

    function buildShareText({ dateStr, history, won, secretRows, progress, streak = 0, played = 0, mode = 'secret' }) {
        const guessHistory = Array.isArray(history) ? history : [];
        const score = won ? `${guessHistory.length}/${MAX_ATTEMPTS}` : `X/${MAX_ATTEMPTS}`;
        const currentStreak = Number.isInteger(streak) && streak >= 0 ? streak : 0;
        const gamesPlayed = Number.isInteger(played) && played >= 0 ? played : 0;
        const rows = mode === 'transparent'
            ? guessHistory.map(colors => (Array.isArray(colors) ? colors : [])
                .map(color => ({ green: '🟩', yellow: '🟨', grey: '⬛' }[color] || '⬛')).join('')).join('\n')
            : guessHistory.map((_, index) => normalizeSecretRow(secretRows?.[index])).join('\n');

        return [
            `🔥 ${currentStreak}-day streak · 🎮 ${gamesPlayed} ${gamesPlayed === 1 ? 'game' : 'games'} played`,
            `Elementle ${dateStr}  ${score}`,
            '',
            rows,
            '',
            ...buildBonusProgressLines(progress),
            '',
            '🧪 Play at: https://elementle.ch'
        ].join('\n');
    }

    function getShareProgress(storage, dateStr) {
        try {
            const stored = JSON.parse(storage.getItem(SHARE_PROGRESS_KEY));
            return stored && stored.date === dateStr ? stored : { date: dateStr };
        } catch (e) {
            return { date: dateStr };
        }
    }

    function saveRoundShareState(storage, dateStr, round, state) {
        const progress = getShareProgress(storage, dateStr);
        progress[round] = state;
        storage.setItem(SHARE_PROGRESS_KEY, JSON.stringify(progress));
    }

    function saveMainShareState(storage, dateStr, main) {
        saveRoundShareState(storage, dateStr, 'main', {
            history: Array.isArray(main.history) ? main.history : [],
            won: !!main.won,
            secretRows: Array.isArray(main.secretRows) ? main.secretRows : []
        });
    }

    function getMainShareState(progress) {
        const main = progress?.main;
        return {
            history: Array.isArray(main?.history) ? main.history : [],
            won: !!main?.won,
            secretRows: Array.isArray(main?.secretRows) ? main.secretRows : []
        };
    }

    function getCurrentStreak(storage, now) {
        return (root?.ElementleStats || stats)?.getCurrentStreak(storage, now) ?? 0;
    }

    function copyTextToClipboard(text) {
        if (root.isSecureContext && root.navigator.clipboard?.writeText) {
            return root.navigator.clipboard.writeText(text);
        }

        const textArea = root.document.createElement('textarea');
        textArea.value = text;
        textArea.setAttribute('readonly', '');
        textArea.style.position = 'fixed';
        textArea.style.left = '-9999px';
        root.document.body.appendChild(textArea);
        textArea.select();
        textArea.setSelectionRange(0, textArea.value.length);

        let copied = false;
        try {
            copied = root.document.execCommand('copy');
        } catch (e) { /* copy fallback failed */ }

        root.document.body.removeChild(textArea);
        return copied ? Promise.resolve() : Promise.reject(new Error('Copy command was unsuccessful'));
    }

    function shareResult(mode = 'secret') {
        const now = new Date();
        const dailyPuzzle = root.DailyPuzzle;
        if (dailyPuzzle?.isCurrentDay() === false) return;

        const storage = root.localStorage;
        let dateStr = dailyPuzzle?.formatDate(dailyPuzzle.getUtcDate(now));
        if (!dateStr) {
            dateStr = now.toISOString().slice(0, 10).split('-').reverse().join('/');
            try {
                dateStr = storage.getItem('elementle-gameDate') || dateStr;
            } catch (e) { /* use the current date when storage is unavailable */ }
        }
        const progress = getShareProgress(storage, dateStr);
        const main = getMainShareState(progress);
        const localStats = (root.ElementleStats || stats)?.load(storage, now);
        const text = buildShareText({
            dateStr,
            history: main.history,
            won: main.won,
            secretRows: main.secretRows,
            progress,
            streak: localStats?.currentStreak,
            played: localStats?.played,
            mode
        });
        root.Analytics?.trackOnce('share');

        if (typeof root.navigator?.share === 'function') {
            return root.navigator.share({ text }).catch(() => {});
        }

        return copyTextToClipboard(text).then(() => {
            const toast = root.document.getElementById('shareToast');
            toast.style.display = 'block';
            root.setTimeout(() => { toast.style.display = 'none'; }, 2000);
        }).catch(() => {
            root.prompt('Copy this to share:', text);
        });
    }

    function showShareControls() {
        root.document.getElementById('shareControls').classList.add('visible');
    }

    return {
        buildSecretRow, buildBonusProgressLines, buildShareText, getShareProgress, saveMainShareState,
        saveBonusShareState: saveRoundShareState, getMainShareState, getCurrentStreak, shareResult, showShareControls
    };
});
