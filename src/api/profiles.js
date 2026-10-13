import { supabaseClient } from '../core/supabaseClient.js';

export async function apiGetProfileStatus(userId) {
    return await supabaseClient.from('profiles').select('status').eq('id', userId).maybeSingle();
}

export async function apiGetProfileDetails(userId) {
    return await supabaseClient.from('profiles').select('email, username, id').eq('id', userId).maybeSingle();
}

export async function apiCheckProfileExists(userId) {
    return await supabaseClient.from('profiles').select('id, username').eq('id', userId).maybeSingle();
}

export async function apiCreateProfile(userId, email, username) {
    return await supabaseClient.from('profiles').insert({
        id: userId,
        email: email ?? null,
        username: username,
        status: true,
    });
}

export async function apiGetProfilesByIds(userIds) {
    return await supabaseClient.from('profiles').select('id, username').in('id', userIds);
}