import { supabaseClient } from '../core/supabaseClient.js';
import { state } from '../state/appState.js';
import { 
    apiGetProfileStatus, 
    apiGetProfileDetails, 
    apiCheckProfileExists, 
    apiCreateProfile 
} from '../api/profiles.js';

export const LOGIN_PAGE_URL = "/index.html";

export function getUsernameFromEmail(email) {
    if (!email) return "new_user";
    return email.split("@")[0];
}

export async function checkUserSession() {
    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();
    if (sessionError || !sessionData?.session) {
        window.location.replace(LOGIN_PAGE_URL);
        return null;
    }

    const userUUID = sessionData.session.user.id;
    state.currentUuid = userUUID;

    const { data: profile, error: profileError } = await apiGetProfileStatus(userUUID);

    if (profileError) {
        console.error('Failed to load profile:', profileError?.message);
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
    const user = session.user;
    const username = getUsernameFromEmail(user.email);

    const { data: existingProfile, error: checkError } = await apiCheckProfileExists(user.id);

    if (existingProfile) {
        return;
    }

    const { error } = await apiCreateProfile(user.id, user.email, username);

    if (error) {
        console.error("Profile creation failed", error.message);
    }
}

export async function loadCurrentUserProfile() {
    const { data: userData, error: userError } = await supabaseClient.auth.getUser();

    if (userError || !userData.user) {
        window.location.replace(LOGIN_PAGE_URL);
        return;
    }

   const { data: profile, error: profileError } = await apiGetProfileDetails(userData.user.id);

    if (profileError) {
        console.error("Failed to load profile:", profileError.message);
        return;
    }

    if (!profile) {
        return;
    }

    const usernameInput = document.getElementById("username");
    const emailInput = document.getElementById("email");

    if (usernameInput) {
        usernameInput.value = profile?.username ?? "";
    }

    if (emailInput) {
        emailInput.value = profile?.email ?? "";
    }
}

export async function isUserActive(userId) {
    const { data: profile, error } = await apiGetProfileStatus(userId);
    if (error || !profile) {
        return false;
    }
    return profile.status === true;
}