/* A name as part of a key: "Linen Shop" is linen-shop. In a file of its own, as the shops need it while the page is still loading. */
export const keyPart = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
