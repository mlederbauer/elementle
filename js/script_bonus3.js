const gameDate = DailyPuzzle.startGame();
let quiz = [];
let answered = 0;
let score = 0;
let questionResults = [];
let selectedAnswers = [];

function saveBonus3Progress() {
    if (!window.GameProgress) return;
    GameProgress.save(gameDate, 'bonus3', {
        quiz,
        answers: selectedAnswers,
        completed: answered === quiz.length && quiz.length > 0
    });
}

function restoreBonus3Progress(saved) {
    if (!saved || !Array.isArray(saved.answers) || saved.answers.length !== quiz.length) return;
    if (saved.answers.some((answer, index) => answer !== null && !quiz[index].options.some(option => option.text === answer))) return;
    selectedAnswers = saved.answers;
    questionResults = selectedAnswers.map((answer, index) => answer === null ? null : answer === quiz[index].correct);
    answered = selectedAnswers.filter(answer => answer !== null).length;
    score = questionResults.filter(result => result === true).length;
}

document.addEventListener('DOMContentLoaded', main);

async function main() {
    let targetElement;
    let saved;
    try {
        const elements = await DailyPuzzle.loadElements();
        if (!DailyPuzzle.isCurrentDay()) return;
        targetElement = DailyPuzzle.getGameElement(elements);
        saved = window.GameProgress?.get(gameDate, 'bonus3');
        if (saved?.quiz?.length) {
            quiz = saved.quiz;
        } else {
            quiz = await DailyPuzzle.loadQuiz(elements, targetElement);
            saved = window.GameProgress?.get(gameDate, 'bonus3');
            quiz = saved?.quiz?.length ? saved.quiz : quiz;
        }
    } catch (error) {
        showNoElement();
        return;
    }
    if (!DailyPuzzle.isCurrentDay()) return;

    document.getElementById('cardNumber').textContent = targetElement.AtomicNumber;
    document.getElementById('cardSymbol').textContent = targetElement.Symbol;
    document.getElementById('cardName').textContent   = targetElement.Element;

    restoreBonus3Progress(saved);
    renderQuiz();
}

function renderQuiz() {
    const container = document.getElementById('quiz');
    container.innerHTML = '';
    if (selectedAnswers.length !== quiz.length) selectedAnswers = quiz.map(() => null);
    if (questionResults.length !== quiz.length) questionResults = quiz.map(() => null);
    // Preserve the quiz on reload even if the scheduled trivia arrives after this page opens.
    saveBonus3Progress();
    updateBonus3ShareProgress();
    quiz.forEach((q, qi) => {
        const block = document.createElement('div');
        block.className = 'question-block';
        block.innerHTML = `<p class="question-text"><span class="q-num">Q${qi + 1}</span>${q.question}</p>`;

        const grid = document.createElement('div');
        grid.className = 'options-grid';

        q.options.forEach(opt => {
            const btn = document.createElement('button');
            btn.className = 'option-btn';
            btn.innerHTML = `<span class="opt-text">${opt.text}</span>`;
            btn.dataset.text    = opt.text;
            btn.dataset.element = opt.element;
            btn.addEventListener('click', () => handleAnswer(qi, opt.text, grid, q));
            grid.appendChild(btn);
        });

        if (selectedAnswers[qi] !== null) revealAnswer(grid, selectedAnswers[qi], q);
        block.appendChild(grid);
        container.appendChild(block);
    });
    if (answered === quiz.length) showResult();
}

function revealAnswer(grid, chosen, q) {
    grid.querySelectorAll('.option-btn').forEach(btn => {
        btn.disabled = true;

        const isChosen  = btn.dataset.text === chosen;
        const isCorrect = btn.dataset.text === q.correct;
        const elemName  = btn.dataset.element;
        const label = document.createElement('span');
        label.className = 'opt-element';

        if (isCorrect) {
            btn.classList.add('opt-correct');
            label.textContent = elemName + ' ✓';
        } else {
            btn.classList.add('opt-dim');
            label.textContent = elemName;
            if (isChosen) {
                btn.classList.add('opt-wrong');
                label.textContent = elemName + ' ✗';
            }
        }
        btn.appendChild(label);
    });
}

function handleAnswer(qi, chosen, grid, q) {
    if (!DailyPuzzle.isCurrentDay() || selectedAnswers[qi] !== null) return;
    revealAnswer(grid, chosen, q);
    selectedAnswers[qi] = chosen;
    if (chosen === q.correct) score++;
    questionResults[qi] = chosen === q.correct;
    answered++;
    updateBonus3ShareProgress();
    saveBonus3Progress();

    if (answered === quiz.length) showResult();
}

function showResult() {
    window.Analytics?.trackOnce('bonus-3');
    window.ElementleStats?.recordBonus(localStorage, gameDate, 'bonus3', score, quiz.length);
    const result = document.getElementById('result');
    const partialMsgs = [
        'Better luck tomorrow!',
        'One right — keep going!',
        'Two out of three — not bad!',
        'So close!',
    ];
    const msg = score === quiz.length
        ? 'Perfect score! You know your elements.'
        : (partialMsgs[score] ?? `${score} right — keep going!`);
    const colorClass = score === quiz.length ? 'result-win' : score >= 1 ? 'result-mid' : 'result-lose';
    result.innerHTML = `
        <p class="${colorClass}">${score}/${quiz.length} correct — ${msg}</p>
        <p class="result-sub">Come back tomorrow for a new element.</p>`;
    document.getElementById('statsLink').innerHTML =
        '<a href="../index.html?stats=1" class="btn-home">View statistics</a>';

    ElementleShare.showShareControls();
}

function updateBonus3ShareProgress() {
    ElementleShare.saveBonusShareState(localStorage, gameDate, 'bonus3', {
        answered,
        total: quiz.length,
        score,
        completed: answered === quiz.length && quiz.length > 0,
        questions: quiz.map(q => q.question),
        types: quiz.map(q => q.type || null),
        results: questionResults
    });
}


function showNoElement() {
    document.querySelector('.container').innerHTML = `
        <p style="margin-bottom:16px">Could not load the game. Refresh to try again.</p>
        <a href="../index.html" class="btn-home">Go to main game</a>`;
}
