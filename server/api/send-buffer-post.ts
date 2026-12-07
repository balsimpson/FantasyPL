import { requireAdmin, requireAdminOrigin } from '../utils/admin'
import { submitSchedulerPost } from '../utils/scheduler-submission'

export default defineEventHandler(async event => {
  assertMethod(event, 'POST')
  await requireAdmin(event)
  requireAdminOrigin(event)
  return submitSchedulerPost(await readBody(event))
})
