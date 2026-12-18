const normalizeSearchValue = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .trim();

const getEditDistance = (left, right) => {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);

  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[right.length];
};

const isAdjacentTransposition = (left, right) => {
  if (left.length !== right.length) return false;
  const differences = [...left].map((character, index) => character === right[index] ? -1 : index).filter((index) => index >= 0);
  return differences.length === 2
    && differences[1] === differences[0] + 1
    && left[differences[0]] === right[differences[1]]
    && left[differences[1]] === right[differences[0]];
};

export const matchesListSearch = (values, query) => {
  const terms = normalizeSearchValue(query).split(/\s+/).filter(Boolean);
  if (!terms.length) return true;

  const fields = values
    .map(normalizeSearchValue)
    .filter(Boolean);
  const words = fields.flatMap((field) => field.split(/[^a-z0-9]+/).filter(Boolean));

  return terms.every((term) => {
    if (fields.some((field) => field.includes(term))) return true;
    if (term.length < 3) return false;

    const allowedDistance = term.length <= 4 ? 1 : term.length <= 8 ? 2 : 3;
    return words.some((word) =>
      word.startsWith(term)
      || isAdjacentTransposition(word, term)
      || getEditDistance(word, term) <= allowedDistance
    );
  });
};
