import { supabaseClient } from "../core/supabaseClient.js";
import { PRESENCE_CHANNEL_NAME } from "../core/constants.js";

let presenceChannel = null;
let presenceCleanupStarted = false;

export async function subscribeToPresence(onSync, userData) {
    if (presenceCleanupStarted) return null;
    const previousChannel = presenceChannel;
    presenceChannel = null;
    if (previousChannel) {
        await supabaseClient.removeChannel(previousChannel);
    }
    if (presenceCleanupStarted) return null;

    presenceChannel = supabaseClient
        .channel(PRESENCE_CHANNEL_NAME)
        .on("presence", { event: "sync" }, () => {
            if (onSync) {
                const channelState = presenceChannel ? presenceChannel.presenceState() : {};
                const activeUsers = Object.values(channelState).flat();
                onSync(activeUsers);
            }
        })
        .subscribe(async (status) => {
            if (status === "SUBSCRIBED" && presenceChannel && userData) {
                await presenceChannel.track({
                    user_id: userData.userId,
                    username: userData.username,
                    online_at: new Date().toISOString(),
                });
            }
        });

    return presenceChannel;
}

export async function removePresenceChannel() {
    presenceCleanupStarted = true;
    if (presenceChannel) {
        await supabaseClient.removeChannel(presenceChannel);
        presenceChannel = null;
    }
}
