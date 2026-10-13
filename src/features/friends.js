import { state } from '../state/appState.js';
import { showPopUp } from '../ui/popup.js';
import { fetchUsers } from '../fetchData/fetchUsers.js';
import {
    displaySearchResults,
    displayFriendRequests,
    displayCurrentFriends,
    displayChatFriends
} from '../fetchData/friendLists.js';
import { apiGetProfilesByIds } from '../api/profiles.js';
import {
    apiGetConnectedUserIds, apiCheckExistingFriendRequest, apiCreateFriendRequest,
    apiGetFriendRequests, apiCancelFriendRequest, apiAcceptFriendRequest,
    apiDeclineFriendRequest, apiUnfriend, apiCheckFriendStatus
} from '../api/friends.js';

// We import these two from homePage for now until we extract the Chat logic next!
import { message, showEmptyChatPanel } from '../homePage.js'; 

export async function getConnectedUserIds() {
    if (!state.currentUuid) return new Set();
    const { data, error } = await apiGetConnectedUserIds(state.currentUuid);
    if (error) {
        console.error("Failed to load existing friend relationships:", error.message);
        return new Set();
    }
    const connectedIds = new Set();
    (data || []).forEach((row) => {
        if (row.user_id && row.user_id !== state.currentUuid) connectedIds.add(row.user_id);
        if (row.friend_id && row.friend_id !== state.currentUuid) connectedIds.add(row.friend_id);
    });
    return connectedIds;
}

export async function loadUsers() {
    const users = await fetchUsers();
    const connectedIds = await getConnectedUserIds();
    state.allUsers = (users || []).filter((user) => !connectedIds.has(user.id));
    displaySearchResults(state.allUsers, "No other users yet");
}

export function searchUsers(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();
    if (!normalized) return state.allUsers;
    return state.allUsers.filter((user) => user.username?.toLowerCase().includes(normalized));
}

export function bindAddFriendButtons() {
    const resultsContainer = document.getElementById("search-results");
    if (!resultsContainer) return;
    resultsContainer.addEventListener("click", (event) => {
        const clickedButton = event.target.closest("button[data-user-id]");
        if (!clickedButton) return;
        sendFriendRequest(clickedButton.dataset.userId);
    });
}

export async function sendFriendRequest(targetUserUuid) {
    if (!targetUserUuid || targetUserUuid === state.currentUuid) {
        showPopUp("Invalid friend target.");
        return;
    }
    const { data: existingRows, error: existingError } = await apiCheckExistingFriendRequest(state.currentUuid, targetUserUuid);
    if (existingError) {
        showPopUp(`Failed to validate existing request: ${existingError.message}`);
        return;
    }
    if (existingRows && existingRows.length > 0) {
        await loadUsers();
        showPopUp("This user is already in your friend flow.");
        return;
    }
    const { data, error } = await apiCreateFriendRequest(state.currentUuid, targetUserUuid);
    if (error) {
        if (error.code === "23505") {
            showPopUp("Friend request already exists.");
            return;
        }
        showPopUp(`Failed to send friend request: ${error.message}`);
        return;
    }
    showPopUp(`Friend request created`);
    await loadFriendRequests();
    await loadUsers();
}

export async function fetchFriendRequests() {
    if (!state.currentUuid) return [];
    const { data: requests, error: requestsError } = await apiGetFriendRequests(state.currentUuid);
    if (requestsError) {
        console.error("Failed to fetch friend requests:", requestsError.message);
        showPopUp(`Failed to load friend requests: ${requestsError.message}`);
        return [];
    }
    if (!requests || requests.length === 0) return [];

    const uniqueUserIds = [...new Set(requests.flatMap((requestRow) => [requestRow.user_id, requestRow.friend_id]))];
    const { data: profileRows, error: profilesError } = await apiGetProfilesByIds(uniqueUserIds);

    if (profilesError) {
        console.error("Failed to fetch usernames:", profilesError.message);
        showPopUp(`Failed to load usernames: ${profilesError.message}`);
        return [];
    }
    const usernameById = new Map((profileRows || []).map((profile) => [profile.id, profile.username]));
    return requests.map((requestRow) => ({
        ...requestRow,
        sender_username: usernameById.get(requestRow.user_id) || "Unknown user",
        receiver_username: usernameById.get(requestRow.friend_id) || "Unknown user",
    }));
}

export function searchChatFriends(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();
    if (!normalized) return state.allChatFriends;
    return state.allChatFriends.filter((friendRow) => (friendRow.other_username || "").toLowerCase().includes(normalized));
}

export async function loadFriendRequests() {
    const requests = await fetchFriendRequests();
    const acceptedFriends = requests.filter((requestRow) => requestRow.status === "accepted");
    const pendingRequests = requests.filter((requestRow) => requestRow.status === "pending");

    state.allChatFriends = acceptedFriends.map((requestRow) => ({
        ...requestRow,
        other_username: requestRow.user_id === state.currentUuid ? requestRow.receiver_username : requestRow.sender_username,
    }));

    displayChatFriends(state.allChatFriends, state.currentUuid);
    displayCurrentFriends(acceptedFriends, state.currentUuid);
    displayFriendRequests(pendingRequests, state.currentUuid);
}

export async function handleFriendRequestAction(action, requestId, targetUserId = null, targetUsername = "") {
    if (!requestId) {
        showPopUp("Missing request id.");
        return;
    }
    if (action === "cancel") {
        const { data, error } = await apiCancelFriendRequest(requestId, state.currentUuid);
        if (error || !data || data.length === 0) {
            showPopUp(error ? `Cancel failed: ${error.message}` : "Cancel failed: no request was removed. Check RLS policy.");
            return;
        }
        showPopUp("Friend request canceled.");
        await loadFriendRequests();
        await loadUsers();
        return;
    }
    if (action === "accept") {
        const { data, error } = await apiAcceptFriendRequest(requestId, state.currentUuid);
        if (error || !data || data.length === 0) {
            showPopUp(error ? `Accept failed: ${error.message}` : "Accept failed: no request was updated. Check RLS policy.");
            return;
        }
        showPopUp("Friend request accepted.");
        await loadFriendRequests();
        await loadUsers();
        return;
    }
    if (action === "decline") {
        const { data, error } = await apiDeclineFriendRequest(requestId, state.currentUuid);
        if (error || !data || data.length === 0) {
            showPopUp(error ? `Decline failed: ${error.message}` : "Decline failed: no request was removed. Check RLS policy.");
            return;
        }
        showPopUp("Friend request declined.");
        await loadFriendRequests();
        await loadUsers();
        return;
    }
    if (action === "unfriend") {
        if(!confirm("Remove this friend? You'll need to send a new request to add them again.")) return;
        const { data, error } = await apiUnfriend(requestId, state.currentUuid);
        if (error || !data || data.length === 0) {
            showPopUp(error ? `Unfriend failed: ${error.message}` : "Unfriend failed: no row was deleted.");
            return;
        }
        showEmptyChatPanel();
        showPopUp("Friend removed.");
        await loadFriendRequests();
        await loadUsers();
        return;
    }
    if (action === "message") {
        message(targetUserId, targetUsername);
    }
}

export async function checkFriendStatus() {
    if(!state.currentUuid || !state.currentChatUuid) return;
    let { data: friends, error } = await apiCheckFriendStatus(state.currentUuid, state.currentChatUuid);
    if(error) {
        console.error("Error checking friendship status:", error.message);
        return;
    }
    if (!friends || friends.status !== "accepted") {
        showPopUp("This chat is no longer available.");
        showEmptyChatPanel();
    }
}

export function bindFriendRequestButtons() {
    const requestList = document.getElementById("friend-request-list");
    if (!requestList) return;
    requestList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-request-id][data-action]");
        if (!clickedButton) return;
        await handleFriendRequestAction(
            clickedButton.dataset.action,
            clickedButton.dataset.requestId,
            clickedButton.dataset.targetUserId || null,
            clickedButton.dataset.targetUsername || ""
        );
    });
}

export function bindCurrentFriendButtons() {
    const currentFriendsList = document.getElementById("current-friends-list");
    if (!currentFriendsList) return;
    currentFriendsList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-request-id][data-action]");
        if (!clickedButton) return;
        await handleFriendRequestAction(
            clickedButton.dataset.action,
            clickedButton.dataset.requestId,
            clickedButton.dataset.targetUserId || null,
            clickedButton.dataset.targetUsername || ""
        );
    });
}

export function bindChatButtons() {
    const chatList = document.getElementById("chat-list");
    if (!chatList) return;
    chatList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-request-id][data-action]");
        if (clickedButton) {
            await handleFriendRequestAction(
                clickedButton.dataset.action,
                clickedButton.dataset.requestId,
                clickedButton.dataset.targetUserId || null,
                clickedButton.dataset.targetUsername || ""
            );
            return;
        }
        const clickedRow = event.target.closest("li.current-chat");
        if(!clickedRow) return;
        await message(clickedRow.dataset.targetUserId, clickedRow.dataset.targetUsername);
    });
}