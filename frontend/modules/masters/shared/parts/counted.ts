/* "1 cell", "2 cells", "1,204 cells": a count in words, the same on every master window. */
export const counted = (count: number, one: string) => `${count.toLocaleString('en-IN')} ${one}${count === 1 ? '' : 's'}`
