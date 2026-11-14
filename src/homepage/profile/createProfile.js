import { supabaseClient } from "../../config/supabaseClient.js";

// email that split eg johnDoe@gmail.com is johnDoe default username
function getUsernameFromEmail(email) {
    if (!email) return "new_user";

    // slice to 30 max to prevent long emails
    return email.split("@")[0].slice(0, 30);
}

export async function createProfileRow(session) {
    // declares user variable and acess user current session
    const user = session.user;
    const username = getUsernameFromEmail(user.email);

    const { data: existingProfile, error: checkError } = await supabaseClient
        .from("profiles")
        .select("id, username")
        .eq("id", user.id) // return that specific user if exist as single
        .maybeSingle();

    if(checkError) {
        console.error("Profile check error: ", checkError.message);
        return;
    }

    // and checked here
    if (existingProfile) {
        console.log("Profile exists already");
        return;
    }

    // new users are inserted
    const { error } = await supabaseClient
        .from("profiles")
        .insert(
            {
                id: user.id,
                email: user.email ?? null,
                username: username,
                status: true,
            }
        );

    if (error) {
        console.error("Profile creation failed", error.message);
    }

    console.log("New profile creation sucessful");
}