import { supabaseClient } from "../core/supabaseClient.js";

export function getUsernameFromEmail(email) {
    return email ? email.split("@")[0] : "new_user";
}

export async function getCurrentUser() {
    const { data, error } = await supabaseClient.auth.getUser();
    return { user: data?.user ?? null, error };
}

export async function getCurrentSession() {
    const { data, error } = await supabaseClient.auth.getSession();
    return { session: data?.session ?? null, error };
}

export async function getProfile(userId, columns = "id, email, username, status") {
    return supabaseClient
        .from("profiles")
        .select(columns)
        .eq("id", userId)
        .maybeSingle();
}

export async function createProfileIfMissing(session) {
    const user = session?.user;
    if (!user) {
        return { data: null, error: null };
    }

    const { data: existingProfile, error: lookupError } = await getProfile(user.id, "id");
    if (lookupError || existingProfile) {
        return { data: existingProfile, error: lookupError };
    }

    return supabaseClient
        .from("profiles")
        .insert({
            id: user.id,
            email: user.email ?? null,
            username: getUsernameFromEmail(user.email),
            status: true,
        });
}

export async function listActiveProfiles(excludedUserId) {
    return supabaseClient
        .from("profiles")
        .select("id, username")
        .neq("id", excludedUserId)
        .eq("status", true)
        .order("username", { ascending: true });
}

export async function updateUsername(userId, username) {
    return supabaseClient
        .from("profiles")
        .update({ username })
        .eq("id", userId)
        .select();
}

export async function setProfileStatus(userId, status) {
    return supabaseClient
        .from("profiles")
        .update({ status })
        .eq("id", userId)
        .select();
}

export async function isUserActive(userId) {
    const { data, error } = await getProfile(userId, "status");
    return !error && data?.status === true;
}

// Aliases for compatibility
export const apiGetProfileStatus = (userId) => getProfile(userId, "status");
export const apiGetProfileDetails = (userId) => getProfile(userId, "email, username, id");
export const apiCheckProfileExists = (userId) => getProfile(userId, "id, username");
export const apiCreateProfile = (userId, email, username) => {
    return supabaseClient.from("profiles").insert({
        id: userId,
        email: email ?? null,
        username,
        status: true,
    });
};
export const apiGetProfilesByIds = (userIds) => {
    return supabaseClient.from("profiles").select("id, username").in("id", userIds);
};
