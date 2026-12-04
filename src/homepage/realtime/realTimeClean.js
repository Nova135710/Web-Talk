import { supabaseClient } from "../../config/supabaseClient";
import { appState } from "../state/appState.js";

export async function cleanupRealtimeChannels() {
    // a flag from appState
    appState.realtimeCleanupStarted = true;

    // grouped as four channel objects
    const channelEntries = [
        ["profiles", appState.profilesChannel],
        ["friends", appState.friendsChannel],
        ["message", appState.messageChannel],
        ["presence", appState.presenceChannel],
        ["talkieMessages", appState.talkieMessagesChannel],
    ];

    
    await Promise.all(
        channelEntries
            // drops the channel if empty or null, no waste time
            .filter(([, channel]) => channel)
            // tell supabase to disconnect all at the same time
            .map(([, channel]) => supabaseClient.removeChannel(channel))
    );

    // reset global state channel variables back to null, so it knows its safety disconnected
    if (appState.profilesChannel === channelEntries[0][1]) appState.profilesChannel = null;
    if (appState.friendsChannel === channelEntries[1][1]) appState.friendsChannel = null;
    if (appState.messageChannel === channelEntries[2][1]) appState.messageChannel = null;
    if (appState.presenceChannel === channelEntries[3][1]) appState.presenceChannel = null;
    if (appState.talkieMessagesChannel === channelEntries[4][1]) appState.talkieMessagesChannel = null;

    console.log("realtime channels is cleaned");
}