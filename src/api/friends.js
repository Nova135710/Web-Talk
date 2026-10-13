import { supabaseClient } from "../core/supabaseClient.js";

export function listRelationshipsForUser(userId) {
    return supabaseClient
        .from("friends")
        .select("id, user_id, friend_id, status, created_at")
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
        .order("created_at", { ascending: false });
}

export function listRelationshipBetweenUsers(userId, otherUserId) {
    return supabaseClient
        .from("friends")
        .select("id, status")
        .or(`and(user_id.eq.${userId},friend_id.eq.${otherUserId}),and(user_id.eq.${otherUserId},friend_id.eq.${userId})`)
        .maybeSingle();
}

export function findExistingRelationship(userId, otherUserId) {
    return supabaseClient
        .from("friends")
        .select("id")
        .or(`and(user_id.eq.${userId},friend_id.eq.${otherUserId}),and(user_id.eq.${otherUserId},friend_id.eq.${userId})`)
        .limit(1);
}

export function createFriendRequest(userId, friendId) {
    return supabaseClient
        .from("friends")
        .insert([{ user_id: userId, friend_id: friendId, status: "pending" }])
        .select()
        .single();
}

export function cancelFriendRequest(requestId, userId) {
    return supabaseClient
        .from("friends")
        .delete()
        .eq("id", requestId)
        .eq("user_id", userId)
        .eq("status", "pending")
        .select("id");
}

export function acceptFriendRequest(requestId, userId) {
    return supabaseClient
        .from("friends")
        .update({ status: "accepted" })
        .eq("id", requestId)
        .eq("friend_id", userId)
        .eq("status", "pending")
        .select("id");
}

export function declineFriendRequest(requestId, userId) {
    return supabaseClient
        .from("friends")
        .delete()
        .eq("id", requestId)
        .eq("friend_id", userId)
        .eq("status", "pending")
        .select("id");
}

export function removeFriend(requestId, userId) {
    return supabaseClient
        .from("friends")
        .delete()
        .eq("id", requestId)
        .eq("status", "accepted")
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`)
        .select("id");
}

export async function getFriendRequestsWithProfiles(userId) {
    const { data: requests, error: requestsError } = await listRelationshipsForUser(userId);
    if (requestsError || !requests?.length) {
        return { data: requests ?? [], error: requestsError };
    }

    const ids = [...new Set(requests.flatMap(({ user_id, friend_id }) => [user_id, friend_id]))];
    const { data: profiles, error: profilesError } = await supabaseClient
        .from("profiles")
        .select("id, username")
        .in("id", ids);

    if (profilesError) {
        return { data: [], error: profilesError };
    }

    const usernames = new Map((profiles ?? []).map(({ id, username }) => [id, username]));
    return {
        data: requests.map((request) => ({
            ...request,
            sender_username: usernames.get(request.user_id) || "Unknown user",
            receiver_username: usernames.get(request.friend_id) || "Unknown user",
        })),
        error: null,
    };
}

// Aliases for compatibility
export const apiGetConnectedUserIds = (userId) => {
    return supabaseClient
        .from("friends")
        .select("user_id, friend_id")
        .or(`user_id.eq.${userId},friend_id.eq.${userId}`);
};
export const apiCheckExistingFriendRequest = (userId, otherUserId) => findExistingRelationship(userId, otherUserId);
export const apiCreateFriendRequest = (userId, otherUserId) => createFriendRequest(userId, otherUserId);
export const apiGetFriendRequests = (userId) => listRelationshipsForUser(userId);
export const apiCancelFriendRequest = (requestId, userId) => cancelFriendRequest(requestId, userId);
export const apiAcceptFriendRequest = (requestId, userId) => acceptFriendRequest(requestId, userId);
export const apiDeclineFriendRequest = (requestId, userId) => declineFriendRequest(requestId, userId);
export const apiUnfriend = (requestId, userId) => removeFriend(requestId, userId);
export const apiCheckFriendStatus = (userId, otherUserId) => listRelationshipBetweenUsers(userId, otherUserId);
