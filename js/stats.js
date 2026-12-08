(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    if (root) root.ElementleStats = api;
})(typeof window !== 'undefined' ? window : null, function () {
    const STATS_KEY = 'elementle-stats';
    const BONUS_ROUNDS = ['bonus1', 'bonus2', 'bonus3'];
    const DAY_MS = 86_400_000;

    function nonNegativeInteger(value) {
        return Number.isInteger(value) && value >= 0 ? value : 0;
    }

    function normalizeDate(value) {
        if (typeof value !== 'string') return '';
        const displayDate = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
        const iso = displayDate ? `${displayDate[3]}-${displayDate[2]}-${displayDate[1]}` : value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
        const date = new Date(iso);
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : '';
    }

    function daysBetween(earlierDate, laterDate) {
        return (Date.parse(laterDate) - Date.parse(earlierDate)) / DAY_MS;
    }

    function defaultStats() {
        return {
            played: 0,
            won: 0,
            currentStreak: 0,
            maxStreak: 0,
            lastPlayedDate: '',
            distribution: [0, 0, 0, 0, 0, 0],
            bonuses: {
                bonus1: { correct: 0, completed: 0, total: 0 },
                bonus2: { correct: 0, completed: 0, total: 0 },
                bonus3: { correct: 0, completed: 0, total: 0 }
            },
            recordedBonusDays: {}
        };
    }

    function normalizeStats(stored) {
        const defaults = defaultStats();
        const source = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
        const bonuses = source.bonuses && typeof source.bonuses === 'object' && !Array.isArray(source.bonuses)
            ? source.bonuses : {};
        const recordedBonusDays = source.recordedBonusDays
            && typeof source.recordedBonusDays === 'object'
            && !Array.isArray(source.recordedBonusDays) ? source.recordedBonusDays : {};

        return {
            played: nonNegativeInteger(source.played),
            won: nonNegativeInteger(source.won),
            currentStreak: nonNegativeInteger(source.currentStreak),
            maxStreak: nonNegativeInteger(source.maxStreak),
            lastPlayedDate: normalizeDate(source.lastPlayedDate),
            distribution: defaults.distribution.map((_, index) => nonNegativeInteger(source.distribution?.[index])),
            bonuses: Object.fromEntries(BONUS_ROUNDS.map(round => [round, {
                correct: nonNegativeInteger(bonuses[round]?.correct),
                completed: nonNegativeInteger(bonuses[round]?.completed),
                total: nonNegativeInteger(bonuses[round]?.total)
            }])),
            recordedBonusDays: Object.fromEntries(
                Object.entries(recordedBonusDays)
                    .filter(([date, rounds]) => typeof date === 'string' && rounds && typeof rounds === 'object' && !Array.isArray(rounds))
                    .map(([date, rounds]) => [date, Object.fromEntries(
                        BONUS_ROUNDS.filter(round => rounds[round] === true).map(round => [round, true])
                    )])
            )
        };
    }

    function readStored(storage, key) {
        try {
            return JSON.parse(storage?.getItem(key));
        } catch (e) {
            return null;
        }
    }

    function readStats(storage) {
        const stored = readStored(storage, STATS_KEY);
        const stats = normalizeStats(stored);
        if (stats.played && !Object.prototype.hasOwnProperty.call(stored, 'lastPlayedDate')) {
            const daily = readStored(storage, 'elementle-daily-progress-v1');
            const share = readStored(storage, 'elementle-share-progress');
            const dailyDate = daily?.rounds?.main?.completed === true ? normalizeDate(daily.date) : '';
            const shareDate = typeof share?.main?.won === 'boolean' ? normalizeDate(share.date) : '';
            stats.lastPlayedDate = dailyDate >= shareDate ? dailyDate : shareDate;
            const lastWon = dailyDate >= shareDate ? daily?.rounds?.main?.won : share?.main?.won;
            // Legacy totals have no game dates. Only the last saved win can be verified.
            stats.currentStreak = stats.currentStreak > 0 && stats.lastPlayedDate && lastWon === true ? 1 : 0;
            save(storage, stats);
        }
        return stats;
    }

    function load(storage, now = new Date()) {
        const stats = readStats(storage);
        const gap = daysBetween(stats.lastPlayedDate, now.toISOString().slice(0, 10));
        if (!Number.isFinite(gap) || gap < 0 || gap > 1) stats.currentStreak = 0;
        return stats;
    }

    function save(storage, stats) {
        try {
            storage?.setItem(STATS_KEY, JSON.stringify(stats));
            return true;
        } catch (e) {
            return false;
        }
    }

    function recordMain(storage, won, usedAttempts, date = new Date().toISOString().slice(0, 10)) {
        const stats = readStats(storage);
        const playedDate = normalizeDate(date);
        if (!playedDate || playedDate <= stats.lastPlayedDate) return stats;

        const consecutive = daysBetween(stats.lastPlayedDate, playedDate) === 1;
        stats.lastPlayedDate = playedDate;
        stats.played++;
        if (won) {
            stats.won++;
            stats.currentStreak = consecutive ? stats.currentStreak + 1 : 1;
            stats.maxStreak = Math.max(stats.maxStreak, stats.currentStreak);
            const bucket = Math.min(Math.max(usedAttempts - 1, 0), stats.distribution.length - 1);
            stats.distribution[bucket]++;
        } else {
            stats.currentStreak = 0;
        }
        save(storage, stats);
        return stats;
    }

    function recordBonus(storage, date, round, correct, total = 1) {
        const stats = load(storage);
        if (!BONUS_ROUNDS.includes(round) || typeof date !== 'string' || !date) return stats;
        if (stats.recordedBonusDays[date]?.[round]) return stats;

        if (!stats.recordedBonusDays[date]) stats.recordedBonusDays[date] = {};
        stats.recordedBonusDays[date][round] = true;
        stats.bonuses[round].completed++;
        stats.bonuses[round].correct += nonNegativeInteger(correct);
        stats.bonuses[round].total += nonNegativeInteger(total);
        save(storage, stats);
        return stats;
    }

    function getCurrentStreak(storage, now) {
        return load(storage, now).currentStreak;
    }

    return { STATS_KEY, defaultStats, normalizeStats, load, save, recordMain, recordBonus, getCurrentStreak };
});
