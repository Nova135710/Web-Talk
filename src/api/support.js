import { supabaseClient } from "../config/supabaseClient.js";

export function createSupportRequest(user, message) {
    return supabaseClient.from("support").insert({
        user_id: user.id,
        user_email: user.email,
        message,
    });
}

export function createDeactivationRequest(user, message) {
    return supabaseClient.from("account deactivation requests").insert({
        user_id: user.id,
        user_email: user.email,
        message,
    });
}
