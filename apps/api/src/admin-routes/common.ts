import { type Context } from 'hono'

import type { AppEnv } from '../app-env'

export const uidOf = (c: Context<AppEnv>) => c.get('session').user.id
