/*
 * "Others…", the last choice of every drop-down of our own words (Ravi, 26 Dec): picked, the person types the word instead.
 */
export const OTHERS = 'Others…'

/* It stands for a word still to be typed, so it is never kept, however it was written on the sheet. */
export const isWordMissing = (typed: string): boolean => /^others?\s*(…|\.*)$/i.test(typed.trim())

/* On an accessory line "Other" may be an old word of the SKU, so only the choice itself counts as still to be typed. */
export const isChoiceLeft = (typed: string): boolean => typed.trim() === OTHERS
