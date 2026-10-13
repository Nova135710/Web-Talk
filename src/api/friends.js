import { supabaseClient } from '../core/supabaseClient.js';

export async function apiGetConnectedUserIds(currentUuid) {
    return await supabaseClient.from("friends")
        .select("user_id, friend_id")
        .or(`user_id.eq.${currentUuid},friend_id.eq.${currentUuid}`);
}

export async function apiCheckExistingFriendRequest(user1, user2) {
    return await supabaseClient.from("friends")
        .select("id")
        .or(`and(user_id.eq.${user1},friend_id.eq.${user2}),and(user_id.eq.${user2},friend_id.eq.${user1})`)
        .limit(1);
}

export async function apiCreateFriendRequest(currentUuid, targetUserUuid) {
    return await supabaseClient.from("friends")
        .insert([{ user_id: currentUuid, friend_id: targetUserUuid, status: "pending" }])
        .select()
        .single();
}

export async function apiGetFriendRequests(currentUuid) {
    return await supabaseClient.from("friends")
        .select("id, user_id, friend_id, status, created_at")
        .or(`user_id.eq.${currentUuid},friend_id.eq.${currentUuid}`)
        .order("created_at", { ascending: false });
}

export async function apiCancelFriendRequest(requestId, currentUuid) {
    return await supabaseClient.from("friends")
        .delete()
        .eq("id", requestId)
        .eq("user_id", currentUuid)
        .eq("status", "pending")
        .select("id");
}

export async function apiAcceptFriendRequest(requestId, currentUuid) {
    return await supabaseClient.from("friends")
        .update({ status: "accepted" })
        .eq("id", requestId)
        .eq("friend_id", currentUuid)
        .eq("status", "pending")
        .select("id");
}

export async function apiDeclineFriendRequest(requestId, currentUuid) {
    return await supabaseClient.from("friends")
        .delete()
        .eq("id", requestId)
        .eq("friend_id", currentUuid)
        .eq("status", "pending")
        .select("id");
}

export async function apiUnfriend(requestId, currentUuid) {
    return await supabaseClient.from("friends")
        .delete()
        .eq("id", requestId)
        .eq("status", "accepted")
        .or(`user_id.eq.${currentUuid},friend_id.eq.${currentUuid}`)
        .select("id");
}

export async function apiCheckFriendStatus(user1, user2) {
    return await supabaseClient.from('friends')
        .select('id, status')
        .or(`and(user_id.eq.${user1},friend_id.eq.${user2}),and(user_id.eq.${user2},friend_id.eq.${user1})`)
        .maybeSingle();
}