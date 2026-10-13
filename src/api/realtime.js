import { supabaseClient } from "../core/supabaseClient.js";

let messageChannel = null;
let messageSubscriptionTask = Promise.resolve();
let realtimeCleanupStarted = false;

export async function subscribeToMessages(conversationUuid, onMessageChange) {
    messageSubscriptionTask = messageSubscriptionTask.then(async () => {
        const previousChannel = messageChannel;
        messageChannel = null;
        if (previousChannel) {
            await supabaseClient.removeChannel(previousChannel);
        }
        if (realtimeCleanupStarted || !conversationUuid) {
            return;
        }

        const newChannel = supabaseClient
            .channel(`chat-${conversationUuid}`)
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "messages",
                    filter: `conversation_id=eq.${conversationUuid}`,
                },
                async (payload) => {
                    if (onMessageChange) {
                        await onMessageChange(payload);
                    }
                }
            )
            .subscribe();

        messageChannel = newChannel;
    });

    await messageSubscriptionTask;
}

export function subscribeToProfiles(onProfileChange) {
    return supabaseClient
        .channel("profiles-live-updates")
        .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "profiles" },
            async (payload) => {
                if (onProfileChange) {
                    await onProfileChange(payload);
                }
            }
        )
        .subscribe();
}

export function subscribeToFriends(onFriendsChange) {
    return supabaseClient
        .channel("friends-live-updates")
        .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "friends" },
            async (payload) => {
                if (onFriendsChange) {
                    await onFriendsChange(payload);
                }
            }
        )
        .subscribe();
}

export async function cleanupRealtimeChannels(extProfilesChannel, extFriendsChannel, extPresenceChannel) {
    realtimeCleanupStarted = true;
    const channelEntries = [
        ["profiles", extProfilesChannel],
        ["friends", extFriendsChannel],
        ["message", messageChannel],
        ["presence", extPresenceChannel],
    ];

    await Promise.all(
        channelEntries
            .filter(([, channel]) => channel)
            .map(([, channel]) => supabaseClient.removeChannel(channel))
    );

    messageChannel = null;
}
