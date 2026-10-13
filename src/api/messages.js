import { supabaseClient } from "../core/supabaseClient.js";
import { CHAT_FILES_BUCKET } from "../core/constants.js";

export function conversationIdForUsers(firstUserId, secondUserId) {
    return [firstUserId, secondUserId].sort().join("_");
}

export function listMessages(conversationId) {
    return supabaseClient
        .from("messages")
        .select("id, created_at, sender_id, message, type, file_path, file_name, storage_path")
        .eq("conversation_id", conversationId)
        .order("created_at", { ascending: true });
}

export function createTextMessage(message) {
    return supabaseClient.from("messages").insert([message]).select();
}

export function createFileMessage(message) {
    return supabaseClient.from("messages").insert([message]).select();
}

export function getMessageForDeletion(messageId) {
    return supabaseClient
        .from("messages")
        .select("type, file_name, storage_path")
        .eq("id", messageId)
        .single();
}

export function deleteMessage(messageId, senderId) {
    return supabaseClient
        .from("messages")
        .delete()
        .eq("id", messageId)
        .eq("sender_id", senderId);
}

// Storage helpers
export function createSignedUrls(paths) {
    return supabaseClient.storage.from(CHAT_FILES_BUCKET).createSignedUrls(paths, 3600);
}

export function uploadChatFile(path, file) {
    return supabaseClient.storage.from(CHAT_FILES_BUCKET).upload(path, file);
}

export function deleteChatFile(path) {
    return supabaseClient.storage.from(CHAT_FILES_BUCKET).remove([path]);
}

// Aliases for compatibility
export const apiSendMessage = (senderId, receiverId, conversationId, messageText) => {
    return createTextMessage({
        sender_id: senderId,
        receiver_id: receiverId,
        message: messageText,
        conversation_id: conversationId,
        type: "text",
    });
};
export const apiGetMessageForDeletion = (messageId) => getMessageForDeletion(messageId);
export const apiDeleteMessage = (messageId, senderId) => deleteMessage(messageId, senderId);
export const apiDeleteFileFromStorage = (path) => deleteChatFile(path);
export const apiGetMessages = (conversationId) => listMessages(conversationId);
export const apiCreateSignedUrls = (filePaths) => createSignedUrls(filePaths);
export const apiUploadFile = (filePath, file) => uploadChatFile(filePath, file);
export const apiSendFileMessage = (senderId, receiverId, conversationId, customType, fileName, storagePath) => {
    return createFileMessage({
        sender_id: senderId,
        receiver_id: receiverId,
        conversation_id: conversationId,
        type: customType,
        file_name: fileName,
        storage_path: storagePath,
    });
};
