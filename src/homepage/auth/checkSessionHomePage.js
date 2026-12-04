import { supabaseClient } from "../../config/supabaseClient";

// checks if user had active session if not go back to login page if valid returns a valid pass and approved
export async function checkUserSession(appState, LOGIN_PAGE_URL) {

    const { data: sessionData, error: sessionError } = await supabaseClient.auth.getSession();

    // error or no session back to homepage
    if (sessionError || !sessionData?.session) {
        window.location.replace(LOGIN_PAGE_URL);
        return null;
    }

    const userUUID = sessionData.session.user.id;
    appState.currentUuid = userUUID;

    const { data: profile, error: profileError } = await supabaseClient
        .from('profiles')
        .select('status')
        .eq('id', userUUID)
        .maybeSingle();

    if (profileError) {
        console.error('Failed to load profile:', profileError?.message);

        // keep the local session when profile request fail
        // a temporary network or supabase error should not sign out the user
        return sessionData.session
    }

    if (!profile) {
        console.log("Auth session exists, but no matching database profile row found.");
        return sessionData.session;
    }

    if (profile?.status === false) {
        await supabaseClient.auth.signOut();
        alert("Account is currently Deactivated\n\nEmail: jobparado13@gmail.com with the subject Account Reactivation Webtalk for account to be active again");
        window.location.replace(LOGIN_PAGE_URL);
        return null;
    }

    return sessionData.session;
}