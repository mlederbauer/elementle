# Elementle

A Wor(l)dle-style daily guessing game for the periodic table
## How to play

**Main game** — guess the secret element of the day. After each guess, letter tiles show how close you are (green = right letter, right position; yellow = right letter, wrong position). The periodic table grid and proximity heat boxes give you additional positional hints.

**Bonus Round 1 — Neighbors** — guess all elements neighboring today's element in the periodic table.

**Bonus Round 2 — Atomic Mass** — guess the atomic mass (in u) within 1 u.

**Bonus Round 3 — True or False?** — two multiple-choice questions about today's element. Only one option per question is correct.

A new element is selected automatically every day at midnight UTC.

---


## Running locally

Open `index.html` directly in a browser, or serve the repo root with any static file server:

```bash
python3 -m http.server 8080
# then visit https://localhost:8080
```

> Note: `fetch()` calls require a server (won't work with `file://` URLs in most browsers).

---

## Sharing results

After completing a game, **Share result** copies the score and five-square periodic-table vicinity indicator for each guess. Choose **Share transparently** to include the detailed letter feedback. Both formats include your total games played and current streak of daily wins.

---

## Daily element update

The browser selects a new puzzle at 00:00 UTC. Each 118-day cycle shuffles the whole periodic table, giving every element one turn. All rounds use the same element for that UTC date, with built-in trivia available while the scheduled quiz is being published.

The daily GitHub Actions workflow runs `generate_daily.py` at 00:00 UTC to create additional trivia for the same element. It commits `data/daily_element.json` and publishes the site to GitHub Pages.

---

Logo from [FreeSVG](https://freesvg.org/prismatic-chemistry). Created by Stefan P. Schmid and Magdalena Lederbauer. We hope you enjoy it as much as we do!
