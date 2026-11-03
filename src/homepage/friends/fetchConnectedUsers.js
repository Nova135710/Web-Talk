import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";


// returns a set of users connected as friends
export async function getConnectedUserIds() {
    
    // if currenUuid invalid then retrun new empty set
    if (!appState.currentUuid) {
        return new Set();
    }

    // supabse api that search current user friends list
    const { data, error } = await supabaseClient
        .from("friends")
        .select("user_id, friend_id")
        .or(`user_id.eq.${appState.currentUuid},friend_id.eq.${appState.currentUuid}`);

    if (error) {
        console.error("Failed to load existing friend relationships:", error.message);
        return new Set();
    }


    const connectedIds = new Set();

    (data || []).forEach((row) => {

        // a check where user currentUuid belong
        // either (user_id) or (friend_id)
        if (row.user_id && row.user_id !== appState.currentUuid) {
            connectedIds.add(row.user_id);
        }
        if (row.friend_id && row.friend_id !== appState.currentUuid) {
            connectedIds.add(row.friend_id);
        }
    });


    // set is used for both frined request and accepted freinds and auto prevent duplicate
    // retun the set
    return connectedIds;
}