import { supabaseClient } from "../core/supabaseClient.js";
import { CHAT_FILES_BUCKET } from "../core/constants.js";

export function uploadFileToBucket(path, file) {
    return supabaseClient.storage.from(CHAT_FILES_BUCKET).upload(path, file);
}

export function createSignedUrlsForFiles(paths) {
    return supabaseClient.storage.from(CHAT_FILES_BUCKET).createSignedUrls(paths, 3600);
}

export function removeFileFromBucket(path) {
    return supabaseClient.storage.from(CHAT_FILES_BUCKET).remove([path]);
}
