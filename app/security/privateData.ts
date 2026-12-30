/*
 * Keeps the private vendor copy on this PC. The preview hands out every file in the project folder, so when it is
 * opened to the office network (to try a page on a phone) private-data/ must still answer this PC only.
 *
 * Errors: another computer gets "403"; a request whose sender is unknown is refused too.
 */
import type { Plugin } from 'vite'

const THIS_PC = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])

export function isPrivateDataAllowed(address: string, sender: string | undefined): boolean {
  return !namesPrivateData(address) || THIS_PC.has(sender ?? '')
}

/* an address can hide the folder's name behind %-codes or capitals; one that cannot be read counts as private */
function namesPrivateData(address: string): boolean {
  try {
    return decodeURIComponent(address).toLowerCase().includes('private-data')
  } catch {
    return true
  }
}

export const privateDataGuard: Plugin = {
  name: 'private-data-guard',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (isPrivateDataAllowed(request.url ?? '', request.socket.remoteAddress)) return next()
      response.statusCode = 403
      response.end('This list opens only on the PC it is kept on.')
    })
  },
}
