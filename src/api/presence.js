import { supabaseClient } from "../core/supabaseClient.js";
import { PRESENCE_CHANNEL_NAME } from "../core/constants.js";

let presenceChannel = null;
let presenceCleanupStarted = false;

// Latest presence snapshot, so a chat opened later can read it instead of
// waiting for the next "sync" event (which only fires when someone joins/leaves).
let presenceReady = false;
let onlineUserIds = new Set();

// true / false once presence has synced, null while we can't know yet
// (not synced yet, or our own connection dropped).
export function isUserOnline(userId) {
    if (!presenceReady) return null;
    return onlineUserIds.has(userId);
}

function resetPresenceSnapshot() {
    presenceReady = false;
    onlineUserIds = new Set();
}

export async function subscribeToPresence(onSync, userData) {
    if (presenceCleanupStarted) return null;
    const previousChannel = presenceChannel;
    presenceChannel = null;
    if (previousChannel) {
        await supabaseClient.removeChannel(previousChannel);
    }
    if (presenceCleanupStarted) return null;
    resetPresenceSnapshot();

    presenceChannel = supabaseClient
        .channel(PRESENCE_CHANNEL_NAME)
        .on("presence", { event: "sync" }, () => {
            const channelState = presenceChannel ? presenceChannel.presenceState() : {};
            const activeUsers = Object.values(channelState).flat();
            onlineUserIds = new Set(activeUsers.map((presence) => presence.user_id));
            presenceReady = true;
            if (onSync) onSync(activeUsers);
        })
        .subscribe(async (status) => {
            if (status === "SUBSCRIBED" && presenceChannel && userData) {
                await presenceChannel.track({
                    user_id: userData.userId,
                    username: userData.username,
                    online_at: new Date().toISOString(),
                });
            } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
                // Our own connection dropped: the old snapshot may be stale, so don't trust it.
                resetPresenceSnapshot();
                if (onSync) onSync([]);
            }
        });

    return presenceChannel;
}

export async function removePresenceChannel() {
    presenceCleanupStarted = true;
    resetPresenceSnapshot();
    if (presenceChannel) {
        await supabaseClient.removeChannel(presenceChannel);
        presenceChannel = null;
    }
}