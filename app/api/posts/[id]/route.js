// DELETE /racchabanda/api/posts/<id>: your reply within 5 minutes, or an admin's delete
// PATCH  /racchabanda/api/posts/<id> {body, mentions?}: edit your reply within 2 days; people
//        newly tagged are told (#44)
import { handleWrite } from '@/lib/route'
import { deleteReply, editReply } from '@/lib/write'
import { deletePhotos, peopleByIds } from '@/lib/site'
import { notifyLater } from '@/lib/later'

export async function DELETE(request, { params }) {
  const { id } = await params
  return handleWrite(request, (store, me) => deleteReply(store, me, { postId: id }, new Date(), { deletePhotos }))
}

export async function PATCH(request, { params }) {
  const { id } = await params
  return handleWrite(request, (store, me, input) => editReply(store, me, { postId: id, body: input.body, mentions: input.mentions }, new Date(), { people: peopleByIds, notify: notifyLater }))
}
