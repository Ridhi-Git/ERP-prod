/* The class names of such a button; `tone` is a section colour. */
export const toolLook = (tone: string, isInUse: boolean): string => `erp-tool erp-tone-${tone}${isInUse ? ' erp-tool-in-use' : ''}`
