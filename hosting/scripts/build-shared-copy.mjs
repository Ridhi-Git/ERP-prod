/*
 * Makes dist-shared/, the copy behind the shareable link, with small copies of the SKU pictures inside.
 * Run `npm run shared-copy`, then publish the folder.
 */
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { APP, makeSharedFolder } from './sharedFolder.mjs'

const OUT = join(APP, 'dist-shared')
await makeSharedFolder({ out: OUT, buildSettings: { VITE_PICTURES_INSIDE: 'yes' } })
execFileSync('python', [join(APP, 'hosting/scripts/shared_pictures.py'), OUT], { stdio: 'inherit' })
