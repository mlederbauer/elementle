const gameDate = DailyPuzzle.startGame();
let elementDataArray = [];
let neighbors;
let maxNeighborGuesses = 0;
let guessesRemaining = 0;
let neighborsGuessed = 0;
const revealedPositions = new Set(); // track which neighbor positions are already guessed
let guessNames = [];

function saveBonus1Progress() {
    if (!window.GameProgress) return;
    const totalNeighbors = Object.values(neighbors || {}).filter(n => n != null).length;
    GameProgress.save(gameDate, 'bonus1', {
        guesses: guessNames,
        guessesRemaining,
        revealedPositions: [...revealedPositions],
        completed: neighborsGuessed === totalNeighbors || guessesRemaining === 0,
        won: neighborsGuessed === totalNeighbors
    });
}

function restoreBonus1Progress() {
    const saved = window.GameProgress?.get(gameDate, 'bonus1');
    if (!saved || !Array.isArray(saved.guesses) || saved.guesses.some(guess => !findElementByName(guess, elementDataArray))) return;

    saved.guesses.forEach(guess => {
        const guessedElement = findElementByName(guess, elementDataArray);
        let correct = false;
        for (const position in neighbors) {
            if (neighbors[position]?.Element === guessedElement.Element && !revealedPositions.has(position)) {
                revealNeighborBox(position, guessedElement);
                revealedPositions.add(position);
                neighborsGuessed++;
                correct = true;
                break;
            }
        }
        guessNames.push(guess);
        updateGuessTable(guess, correct);
    });
    guessesRemaining = Math.max(0, maxNeighborGuesses - guessNames.length);
    updateRemainingGuessesDisplay();
    updateBonus1ShareProgress();
    if (saved.completed) showBonus1Result(saved.won);
}

document.addEventListener('DOMContentLoaded', main);

function findElementByName(elementName, elementsArray) {
    return elementsArray.find(el => el.Element.toLowerCase() === elementName.toLowerCase());
}

function getNeighboringElements(targetElement, elementsArray) {
    const { Period, Group } = targetElement;

    const topNeighbor = Period > 1 && Period !== 8
        ? elementsArray.find(el => el.Period === Period - 1 && el.Group === Group) : null;
    const bottomNeighbor = Period < 7 && Period !== 0
        ? elementsArray.find(el => el.Period === Period + 1 && el.Group === Group) : null;
    const rightNeighbor = Group < 18
        ? elementsArray.find(el => el.Period === Period && el.Group === Group + 1) : null;
    const leftNeighbor = Group > 1
        ? elementsArray.find(el => el.Period === Period && el.Group === Group - 1) : null;

    return { top: topNeighbor, bottom: bottomNeighbor, right: rightNeighbor, left: leftNeighbor };
}

function createBox(element, isNeighbor = false) {
    const box = document.createElement('div');
    box.classList.add(isNeighbor ? 'neighborBox' : 'elementBox');

    if (!isNeighbor) {
        const symbol = document.createElement('p');
        symbol.textContent = element.Symbol;
        box.appendChild(symbol);

        const atomicNumber = document.createElement('span');
        atomicNumber.classList.add('atomicNumber');
        atomicNumber.textContent = element.AtomicNumber;
        box.appendChild(atomicNumber);
    }

    return box;
}

function displayElementAndNeighbors(element, neighbors) {
    const elementContainer = document.getElementById('elementContainer');
    elementContainer.innerHTML = '';

    const elementBox = createBox(element);
    elementContainer.appendChild(elementBox);
    elementBox.style.gridColumn = '2';
    elementBox.style.gridRow = '2';

    const positions = { top: '1', bottom: '3', left: '1', right: '3' };
    for (let position in neighbors) {
        if (neighbors[position]) {
            const neighborBox = createBox(neighbors[position], true);
            neighborBox.id = `neighbor-${position}`;
            elementContainer.appendChild(neighborBox);
            neighborBox.style.gridColumn = (position === 'left' || position === 'right') ? positions[position] : '2';
            neighborBox.style.gridRow = (position === 'top' || position === 'bottom') ? positions[position] : '2';
        }
    }
}

function revealNeighborBox(position, guessedElement) {
    const neighborBox = document.getElementById(`neighbor-${position}`);
    if (!neighborBox) return;
    neighborBox.classList.remove('neighborBox');
    neighborBox.classList.add('elementBox');
    const symbol = document.createElement('p');
    symbol.textContent = guessedElement.Symbol;
    neighborBox.appendChild(symbol);
    const atomicNumber = document.createElement('span');
    atomicNumber.classList.add('atomicNumber');
    atomicNumber.textContent = guessedElement.AtomicNumber;
    neighborBox.appendChild(atomicNumber);
}

function handleGuess(event) {
    event.preventDefault();
    if (!DailyPuzzle.isCurrentDay()) return;
    const guessInput = document.getElementById('guessInput');
    const guess = guessInput.value.trim();
    const invalidGuessMessage = document.getElementById('invalidGuessMessage');

    if (!guess || guessesRemaining <= 0) return;

    const guessedElement = findElementByName(guess, elementDataArray);
    if (!guessedElement) {
        invalidGuessMessage.textContent = 'Not a valid element. Please enter a valid chemical element name.';
        invalidGuessMessage.style.color = 'red';
        guessInput.value = '';
        return;
    }

    invalidGuessMessage.textContent = '';
    let guessCorrect = false;

    for (let position in neighbors) {
        if (
            neighbors[position] &&
            neighbors[position].Element.toLowerCase() === guessedElement.Element.toLowerCase() &&
            !revealedPositions.has(position)
        ) {
            revealNeighborBox(position, guessedElement);
            revealedPositions.add(position);
            guessCorrect = true;
            neighborsGuessed++;
            break;
        }
    }

    updateGuessTable(guessedElement.Element, guessCorrect);
    guessNames.push(guessedElement.Element);
    guessesRemaining--;
    updateRemainingGuessesDisplay();
    updateBonus1ShareProgress();
    checkGameEnd();
    saveBonus1Progress();

    guessInput.value = '';
}

function updateRemainingGuessesDisplay() {
    document.getElementById('remainingGuesses').textContent = `Remaining Guesses: ${guessesRemaining}`;
}

function updateGuessTable(guess, isCorrect) {
    const tbody = document.getElementById('guessTable').getElementsByTagName('tbody')[0];
    const newRow = tbody.insertRow();
    newRow.className = isCorrect ? 'correctGuess' : 'incorrectGuess';
    newRow.insertCell(0).textContent = guess;
}

function checkGameEnd() {
    const totalNeighbors = Object.values(neighbors).filter(n => n != null).length;
    if (neighborsGuessed === totalNeighbors) showBonus1Result(true);
    else if (guessesRemaining === 0) showBonus1Result(false);
}

function showBonus1Result(won) {
    window.Analytics?.trackOnce('bonus-1');
    window.ElementleStats?.recordBonus(localStorage, gameDate, 'bonus1', won ? 1 : 0);
    const resultMessage = document.getElementById('resultMessage');
    document.getElementById('guessForm').style.display = 'none';
    if (won) {
        resultMessage.innerHTML = "<div id='nextBonusPage'>Next round</div>";
        document.getElementById('nextBonusPage').addEventListener('click', () => {
            if (DailyPuzzle.isCurrentDay()) window.location.href = 'bonuspage_2.html';
        });
    } else {
        resultMessage.innerHTML = "<p class='bonus-result-message'>Out of guesses! You didn't find all neighboring elements.</p><div id='nextBonusPage'>Next round</div>";
        document.getElementById('nextBonusPage').addEventListener('click', () => {
            if (DailyPuzzle.isCurrentDay()) window.location.href = 'bonuspage_2.html';
        });
    }
    resultMessage.style.display = 'block';
    ElementleShare.showShareControls();
}

function populateDatalist(elements) {
    const input = document.getElementById('guessInput');
    const list = document.getElementById('elementsList');
    const sorted = [...elements].sort((a, b) => a.Element.localeCompare(b.Element));
    input.addEventListener('input', () => {
        const query = input.value.trim().toLowerCase();
        list.innerHTML = '';
        if (!query) return;
        sorted.filter(el => el.Element.toLowerCase().startsWith(query)).forEach(el => {
            const item = document.createElement('li');
            item.textContent = el.Element;
            item.addEventListener('mousedown', event => {
                event.preventDefault();
                input.value = el.Element;
                list.innerHTML = '';
            });
            list.appendChild(item);
        });
    });
}

async function main() {
    try {
        elementDataArray = await DailyPuzzle.loadElements();
    } catch (error) {
        document.querySelector('.container').innerHTML =
            '<p>Could not load the game. Refresh to try again.</p>' +
            '<a href="../index.html">Back to main game</a>';
        return;
    }
    if (!DailyPuzzle.isCurrentDay()) return;
    const mainElement = DailyPuzzle.getGameElement(elementDataArray);
    populateDatalist(elementDataArray);

    neighbors = getNeighboringElements(mainElement, elementDataArray);
    maxNeighborGuesses = Object.values(neighbors).filter(n => n != null).length * 2;
    guessesRemaining = maxNeighborGuesses;
    displayElementAndNeighbors(mainElement, neighbors);
    document.getElementById('guessForm').addEventListener('submit', handleGuess);
    updateRemainingGuessesDisplay();
    restoreBonus1Progress();
    updateBonus1ShareProgress();
}

function updateBonus1ShareProgress() {
    const totalNeighbors = Object.values(neighbors || {}).filter(n => n != null).length;
    ElementleShare.saveBonusShareState(localStorage, gameDate, 'bonus1', {
        guessed: neighborsGuessed,
        total: totalNeighbors,
        attemptsUsed: maxNeighborGuesses - guessesRemaining,
        maxAttempts: maxNeighborGuesses,
        completed: neighborsGuessed === totalNeighbors || guessesRemaining === 0
    });
}
