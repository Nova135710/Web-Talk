import { supabaseClient } from "../../core/supabaseClient.js";
import { state } from "../../state/appState.js";
import { LOGIN_PAGE_URL } from "../../core/constants.js";
import { 
    getProfile, 
    createProfileIfMissing,
    getUsernameFromEmail as apiGetUsernameFromEmail 
} from "../../api/profiles.js";

export function getUsernameFromEmail(email) {
    return apiGetUsernameFromEmail(email);
}

export async function checkUserSession() {
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError || !sessionData?.session) {
        window.location.replace(LOGIN_PAGE_URL);
        return null;
    }

    const userUUID = sessionData.session.user.id;
    state.currentUuid = userUUID;

    const { data: profile, error: profileError } = await getProfile(userUUID, "status");

    if (profileError) {
        console.error("Failed to load profile:", profileError?.message);
        return sessionData.session;
    }

    if (!profile) {
        return sessionData.session;
    }

    if (profile?.status === false) {
        await supabaseClient.auth.signOut();
        alert("Account is currently Deactivated\n\nEmail: jobparado06@gmail.com with the subject Account Reactivation Webtalk for account to be active again");
        window.location.replace(LOGIN_PAGE_URL);
        return null;
    }

    return sessionData.session;
}

export async function createProfileRow(session) {
    const { error } = await createProfileIfMissing(session);
    if (error) {
        console.error("Profile creation failed", error.message);
    }
}

export async function logOut(onCleanup) {
    if (onCleanup) {
        await onCleanup();
    }

    const { error } = await supabaseClient.auth.signOut({ scope: "local" });
    if (error) {
        console.log(error.message);
        return;
    }

    state.currentUuid = null;
    state.currentChatUuid = null;
    state.currentChatUsername = "";
    state.currentConversationUuid = null;
    state.allChatFriends = [];
    state.isRefreshingUsernameViews = false;

    window.location.replace(LOGIN_PAGE_URL);
}

export function watchAuthChanges() {
    supabaseClient.auth.onAuthStateChange((_event, session) => {
        if (!session) {
            window.location.replace(LOGIN_PAGE_URL);
        }
    });
}
