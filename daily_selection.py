"""Daily element selection shared with the browser's UTC puzzle schedule."""

from datetime import date


START_DATE = date(2024, 1, 1)
UINT32_SIZE = 1 << 32
UINT32_MASK = UINT32_SIZE - 1


def _mulberry32(state):
    # Match JavaScript's 32-bit multiplication and unsigned shifts.
    mixed = ((state ^ (state >> 15)) * (state | 1)) & UINT32_MASK
    mixed ^= (mixed + (mixed ^ (mixed >> 7)) * (mixed | 61)) & UINT32_MASK
    return mixed ^ (mixed >> 14)


def _shuffle_elements(elements, seed):
    order = elements.copy()
    state = seed
    for index in range(len(order) - 1, 0, -1):
        state = (state + 0x6D2B79F5) & UINT32_MASK
        swap_index = _mulberry32(state) * (index + 1) // UINT32_SIZE
        order[index], order[swap_index] = order[swap_index], order[index]
    return order


def select_daily_element(elements, day):
    day_index = (day - START_DATE).days
    cycle, position = divmod(day_index, len(elements))
    order = _shuffle_elements(elements, cycle)
    if position < 2 and order[0] == _shuffle_elements(elements, cycle - 1)[-1]:
        return order[1 - position]
    return order[position]
