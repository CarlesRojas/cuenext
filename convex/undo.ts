import { mutation } from './_generated/server'
import { restoreUndo, undoSnapshot } from './lib/undo'
import { requireUser } from './requireUser'

export const undoAction = mutation({
  args: { snapshot: undoSnapshot },
  handler: async (context, { snapshot }) => {
    const userId = await requireUser(context)

    return await restoreUndo(context, userId, snapshot)
  },
})
