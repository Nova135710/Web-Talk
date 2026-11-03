import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";

export async function loadCurrentUserProfile() {
    const { data: userData, error: userError } = await supabaseClient.auth.getUser();

    if (userError || !userData.user) {
        window.location.replace(appState.loginPageUrl);
        return;
    }

    // supabase query to check the existing profile with their id
    const { data: profile, error: profileError } = await supabaseClient
        .from("profiles")
        .select("email, username, id")
        .eq("id", userData.user.id)
        .maybeSingle();

    if (profileError) {
        console.error("Failed to load profile:", profileError.message);
        return;
    }

    // has valid supabase auth, but no matching row exist
    if (!profile) {
        console.log("profile error with auth but no matching row");
        return;
    }

    appState.myUsername = profile.username || "";

    const usernameInput = document.getElementById("username");
    const emailInput = document.getElementById("email");

    if (usernameInput) {
        usernameInput.value = profile?.username ?? "empty please contact support for fix";
    }

    if (emailInput) {
        emailInput.value = profile?.email ?? "empty please contact support for fix";
    }

}