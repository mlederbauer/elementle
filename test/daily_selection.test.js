const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const test = require('node:test');
const elements = require('../data/elements_simple.json');
const { getDailyElement } = require('../js/daily_puzzle');

test('browser and generator select the same element across UTC dates', () => {
    const dates = Array.from({ length: 370 }, (_, day) =>
        new Date(Date.UTC(2026, 0, 1 + day)).toISOString().slice(0, 10))
        .concat('2036-04-10', '2036-04-11', '2036-04-12');
    const browserPicks = dates.map(date => getDailyElement(elements, date).AtomicNumber);
    const generatorPicks = JSON.parse(execFileSync('python3', ['-c', `
from datetime import date
import json
import sys
from daily_selection import select_daily_element

with open('data/elements_simple.json') as dataset:
    elements = json.load(dataset)
days = json.load(sys.stdin)
print(json.dumps([select_daily_element(elements, date.fromisoformat(day))['AtomicNumber'] for day in days]))
`], { cwd: path.resolve(__dirname, '..'), encoding: 'utf8', input: JSON.stringify(dates) }));

    assert.deepEqual(browserPicks, generatorPicks);
});

test('each shuffle covers all elements and avoids a repeat where two cycles meet', () => {
    const cycleLength = elements.length;
    const expected = elements.map(element => element.AtomicNumber);
    // With the fixed seed, the raw shuffles would repeat a pick at the April 11 boundary.
    const picks = Array.from({ length: 2 * cycleLength }, (_, index) => {
        const date = new Date(Date.UTC(2036, 3, 11 - cycleLength + index)).toISOString().slice(0, 10);
        return getDailyElement(elements, date).AtomicNumber;
    });
    const firstCycle = picks.slice(0, cycleLength);
    const secondCycle = picks.slice(cycleLength);

    assert.deepEqual(new Set(firstCycle), new Set(expected));
    assert.deepEqual(new Set(secondCycle), new Set(expected));
    assert.notDeepEqual(firstCycle, secondCycle);
    assert.notEqual(firstCycle.at(-1), secondCycle[0]);
    assert.deepEqual(elements.map(element => element.AtomicNumber), expected);
});
