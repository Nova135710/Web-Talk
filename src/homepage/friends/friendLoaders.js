import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";
import { fetchUsers } from "./fetchAllUsers.js";
import { getConnectedUserIds } from "./fetchConnectedUsers.js";
import {
    displaySearchResults,
    displayFriendRequests,
    displayCurrentFriends,
    displayChatFriends
} from "../ui/friendLists.js";
import { showPopUp } from "../ui/popUp.js";


// a functions that refresh and load users and connected friends
export async function loadUsers() {
    const users = await fetchUsers();
    const connectedIds = await getConnectedUserIds();

    // Filters out anyone you are already friends with or have pending requests wit
    appState.allUsers = (users || []).filter((user) => !connectedIds.has(user.id));

    // calls a function that displays the list of new available friends to add in the friends tab
    displaySearchResults(appState.allUsers, "No other users yet");
}

// a function that search specific user based on their username
export function searchUsers(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();

    if (!normalized) {
        return appState.allUsers;
    }

    return appState.allUsers.filter((user) => user.username?.toLowerCase().includes(normalized));
}


// the search function in the main chat search contacts results
export function searchChatFriends(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();

    if (!normalized) {
        return appState.allChatFriends;
    }

    return appState.allChatFriends.filter((friendRow) =>
        (friendRow.other_username || "").toLowerCase().includes(normalized)
    );
}

// loads the entire friend request workflow
export async function loadFriendRequests() {

    // fetch all current friendrequest the user had 
    const requests = await fetchFriendRequests();

    // sort the request to acceppted and pending depending if the user made the first move
    const acceptedFriends = requests.filter((requestRow) => requestRow.status === "accepted");
    const pendingRequests = requests.filter((requestRow) => requestRow.status === "pending");

    // Save accepted friends with the other person's username for the Chats list.
    appState.allChatFriends = acceptedFriends.map((requestRow) => ({
        ...requestRow,
        other_username: requestRow.user_id === appState.currentUuid
            ? requestRow.receiver_username
            : requestRow.sender_username,
    }));

    // Current main friends available list Main homepage Chat
    displayChatFriends(appState.allChatFriends, appState.currentUuid);

    // current friend list
    displayCurrentFriends(acceptedFriends, appState.currentUuid);

    // display the incoming friend request
    displayFriendRequests(pendingRequests, appState.currentUuid);
}

// no export as its private and fetches latest friend requets and it fetches current friend requests
async function fetchFriendRequests() {
    // No logged-in user means there is nothing to load.
    if (!appState.currentUuid) {
        return [];
    }

    // Get friend requests involving the current user.
    const { data: requests, error: requestsError } = await supabaseClient
        .from("friends")
        .select("id, user_id, friend_id, status, created_at")
        .or(`user_id.eq.${appState.currentUuid},friend_id.eq.${appState.currentUuid}`)
        .order("created_at", { ascending: false });

    // Stop if the request failed.
    if (requestsError) {
        console.error("Failed to fetch friend requests:", requestsError.message);
        showPopUp(`Failed to load friend requests: ${requestsError.message}`);
        return [];
    }

    // No friends or requests found.
    if (!requests || requests.length === 0) {
        return [];
    }

    // Collect the IDs of everyone in the friend relationships.
    const uniqueUserIds = [...new Set(
        requests.flatMap((requestRow) => [
            requestRow.user_id,
            requestRow.friend_id
        ])
    )];

    // Get usernames for those users.
    const { data: profileRows, error: profilesError } = await supabaseClient
        .from("profiles")
        .select("id, username")
        .in("id", uniqueUserIds);

    // Stop if the profile lookup failed.
    if (profilesError) {
        console.error("Failed to fetch usernames:", profilesError.message);
        showPopUp(`Failed to load usernames: ${profilesError.message}`);
        return [];
    }

    // Make a lookup table so we can find a username using a user ID.
    const usernameById = new Map(
        (profileRows || []).map((profile) => [
            profile.id,
            profile.username
        ])
    );

    // Add the sender and receiver usernames to each request.
    // Deactivated users are intentionally kept here so old chats remain visible.
    return requests.map((requestRow) => ({
        ...requestRow,
        sender_username:
            usernameById.get(requestRow.user_id) || "Unknown user",
        receiver_username:
            usernameById.get(requestRow.friend_id) || "Unknown user",
    }));
}