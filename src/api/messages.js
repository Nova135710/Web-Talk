import { supabaseClient } from '../core/supabaseClient.js';

export async function apiSendMessage(senderId, receiverId, conversationId, messageText) {
    return await supabaseClient.from('messages').insert([{
        sender_id: senderId,
        receiver_id: receiverId,
        message: messageText,
        conversation_id: conversationId,
        type: "text"
    }]).select();
}

export async function apiGetMessageForDeletion(messageId) {
    return await supabaseClient.from('messages')
        .select('type,file_name,storage_path')
        .eq('id', messageId)
        .single();
}

export async function apiDeleteMessage(messageId, senderId) {
    return await supabaseClient.from('messages')
        .delete()
        .eq('id', messageId)
        .eq("sender_id", senderId);
}

export async function apiDeleteFileFromStorage(path) {
    return await supabaseClient.storage.from('chat_files').remove([path]);
}

export async function apiGetMessages(conversationId) {
    return await supabaseClient.from('messages')
        .select('id, created_at, sender_id, message, type, file_path, file_name, storage_path')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true });
}

export async function apiCreateSignedUrls(filePaths) {
    return await supabaseClient.storage.from('chat_files').createSignedUrls(filePaths, 3600);
}

export async function apiUploadFile(filePath, file) {
    return await supabaseClient.storage.from('chat_files').upload(filePath, file);
}

export async function apiSendFileMessage(senderId, receiverId, conversationId, customType, fileName, storagePath) {
    return await supabaseClient.from('messages').insert([{
        sender_id: senderId,
        receiver_id: receiverId,
        conversation_id: conversationId,
        type: customType,
        file_name: fileName,
        storage_path: storagePath
    }]).select();
}