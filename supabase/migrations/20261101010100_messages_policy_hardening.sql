-- =====================================================================
-- messages: lock down what can be sent, and stop messages being edited
--
-- BEFORE
--   * the sender could UPDATE any column of a sent message, for example change
--     receiver_id afterwards and skip the friendship check
--   * INSERT only checked "sender is me, receiver is active, we are friends":
--       - conversation_id could be any text (message lands in another chat)
--       - storage_path could point at SOMEONE ELSE'S file, which then made that
--         file readable by you through the "participant can view" storage policy
--       - type / file_path / sizes were unchecked
--
-- AFTER (matches exactly what appState.js sends)
--   insert : sender is me AND I am active AND receiver is active AND we are
--            accepted friends AND conversation_id is the sorted pair
--            "<smaller uuid>_<larger uuid>" (same as [a, b].sort().join("_"))
--            AND one of:
--              text message : type 'text', 1..4000 characters, no file fields
--              file message : type image|video|audio|file, a file_name, and a
--                             storage_path that is a file I uploaded myself
--   update : no policy at all -> nobody can edit a message (the app never does)
--   delete : unchanged (only the sender can delete their message)
--   select : unchanged (sender or receiver)
-- =====================================================================

drop policy if exists "update" on public.messages;

alter policy "insert" on public.messages
  with check (
    auth.uid() = sender_id
    and conversation_id = (
          least(sender_id::text    collate "C", receiver_id::text collate "C")
          || '_' ||
          greatest(sender_id::text collate "C", receiver_id::text collate "C")
        )
    and file_path is null
    and (
      -- text message
      ( type = 'text'
        and storage_path is null
        and file_name    is null
        and nullif(btrim(message), '') is not null
        and char_length(message) <= 4000 )
      or
      -- file message: the file must already exist in the bucket and be mine
      ( type in ('image', 'video', 'audio', 'file')
        and message is null
        and file_name is not null
        and char_length(file_name) <= 255
        and storage_path is not null
        and exists (
              select 1
                from storage.objects o
               where o.bucket_id = 'chat_files'
                 and o.name      = messages.storage_path
                 and o.owner     = auth.uid() ) )
    )
    and exists (select 1 from public.profiles p where p.id = auth.uid()            and p.status = true)
    and exists (select 1 from public.profiles p where p.id = messages.receiver_id  and p.status = true)
    and exists (
          select 1
            from public.friends f
           where f.status = 'accepted'
             and (   (f.user_id   = auth.uid() and f.friend_id = messages.receiver_id)
                  or (f.friend_id = auth.uid() and f.user_id   = messages.receiver_id) ) )
  );
