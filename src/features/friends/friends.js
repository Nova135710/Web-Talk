import { state } from "../../state/appState.js";
import { showPopUp } from "../../ui/popup.js";
import { 
    listActiveProfiles, 
    apiGetProfilesByIds 
} from "../../api/profiles.js";
import {
    apiGetConnectedUserIds,
    apiCheckExistingFriendRequest,
    apiCreateFriendRequest,
    apiGetFriendRequests,
    apiCancelFriendRequest,
    apiAcceptFriendRequest,
    apiDeclineFriendRequest,
    apiUnfriend,
    apiCheckFriendStatus
} from "../../api/friends.js";
import {
    displaySearchResults,
    displayFriendRequests,
    displayCurrentFriends
} from "./friends.view.js";
import { displayChatFriends } from "../chat/chatList.view.js";
import { openChat, showEmptyChatPanel } from "../chat/chat.js";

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
    const { data: users, error } = await listActiveProfiles(state.currentUuid);
    if (error) {
        console.error("Error loading users:", error.message);
    }
    const connectedIds = await getConnectedUserIds();
    state.allUsers = (users || []).filter((user) => !connectedIds.has(user.id));
    displaySearchResults(state.allUsers, "No other users yet");
}

export function searchUsers(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();
    if (!normalized) return state.allUsers;
    return state.allUsers.filter((user) => user.username?.toLowerCase().includes(normalized));
}

export function searchChatFriends(searchTerm) {
    const normalized = searchTerm.trim().toLowerCase();
    if (!normalized) return state.allChatFriends;
    return state.allChatFriends.filter((friendRow) => (friendRow.other_username || "").toLowerCase().includes(normalized));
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
        showPopUp("Error checking existing request.");
        return;
    }

    if (existingRows && existingRows.length > 0) {
        showPopUp("A request or connection already exists with this user.");
        return;
    }

    const { data, error } = await apiCreateFriendRequest(state.currentUuid, targetUserUuid);
    if (error) {
        showPopUp("Failed to send friend request.");
        return;
    }

    if (data) {
        showPopUp("Friend request sent.");
        await loadUsers();
        await loadFriendRequests();
    }
}

export async function loadFriendRequests() {
    if (!state.currentUuid) return [];

    const { data: requests, error: requestsError } = await apiGetFriendRequests(state.currentUuid);
    if (requestsError) {
        console.error("Failed to fetch friend requests:", requestsError.message);
        showPopUp("Failed to fetch friend requests.");
        return [];
    }

    const userIds = [...new Set(
        requests.flatMap((r) => [r.user_id, r.friend_id]).filter(Boolean)
    )];

    let usernameMap = {};
    if (userIds.length > 0) {
        const { data: profiles, error: profilesError } = await apiGetProfilesByIds(userIds);
        if (!profilesError && profiles) {
            profiles.forEach((profile) => {
                usernameMap[profile.id] = profile.username;
            });
        }
    }

    const enhancedRequests = requests.map((req) => ({
        ...req,
        sender_username: usernameMap[req.user_id] || "Unknown",
        receiver_username: usernameMap[req.friend_id] || "Unknown",
    }));

    const acceptedFriends = enhancedRequests.filter((r) => r.status === "accepted");
    const pendingRequests = enhancedRequests.filter((r) => r.status === "pending");

    state.allChatFriends = acceptedFriends.map((requestRow) => ({
        ...requestRow,
        other_username: requestRow.user_id === state.currentUuid ? requestRow.receiver_username : requestRow.sender_username,
    }));

    displayChatFriends(state.allChatFriends, state.currentUuid);
    displayCurrentFriends(acceptedFriends, state.currentUuid);
    displayFriendRequests(pendingRequests, state.currentUuid);

    return enhancedRequests;
}

export function bindFriendRequestButtons() {
    const requestList = document.getElementById("friend-request-list");
    if (!requestList) return;
    requestList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-action]");
        if (!clickedButton) return;
        const requestId = clickedButton.dataset.requestId;
        const action = clickedButton.dataset.action;
        await handleFriendRequestAction(requestId, action);
    });
}

export function bindCurrentFriendButtons() {
    const currentFriendsList = document.getElementById("current-friends-list");
    if (!currentFriendsList) return;
    currentFriendsList.addEventListener("click", async (event) => {
        const clickedButton = event.target.closest("button[data-action]");
        if (!clickedButton) return;
        const requestId = clickedButton.dataset.requestId;
        const action = clickedButton.dataset.action;
        const targetUserId = clickedButton.dataset.targetUserId;
        const targetUsername = clickedButton.dataset.targetUsername;

        if (action === "message") {
            await openChat(targetUserId, targetUsername);
        } else {
            await handleFriendRequestAction(requestId, action);
        }
    });
}

export function bindChatButtons() {
    const chatList = document.getElementById("chat-list");
    if (!chatList) return;

    chatList.addEventListener("click", async (event) => {
        const clickedElement = event.target.closest("button[data-action='message'], li.current-chat");
        if (!clickedElement) return;

        const targetUserId = clickedElement.dataset.targetUserId;
        const targetUsername = clickedElement.dataset.targetUsername;

        if (targetUserId && targetUsername) {
            await openChat(targetUserId, targetUsername);
        }
    });
}

export async function handleFriendRequestAction(requestId, action) {
    if (!requestId || !action) return;

    if (action === "cancel") {
        const { data, error } = await apiCancelFriendRequest(requestId, state.currentUuid);
        if (error || !data || data.length === 0) {
            showPopUp("Failed to cancel friend request.");
            return;
        }
        showPopUp("Friend request cancelled.");
    } else if (action === "accept") {
        const { data, error } = await apiAcceptFriendRequest(requestId, state.currentUuid);
        if (error || !data || data.length === 0) {
            showPopUp("Failed to accept friend request.");
            return;
        }
        showPopUp("Friend request accepted.");
    } else if (action === "decline") {
        const { data, error } = await apiDeclineFriendRequest(requestId, state.currentUuid);
        if (error || !data || data.length === 0) {
            showPopUp("Failed to decline friend request.");
            return;
        }
        showPopUp("Friend request declined.");
    } else if (action === "unfriend") {
        const confirmUnfriend = confirm("Are you sure you want to unfriend this user?");
        if (!confirmUnfriend) return;

        const { data, error } = await apiUnfriend(requestId, state.currentUuid);
        if (error || !data || data.length === 0) {
            showPopUp("Failed to unfriend user.");
            return;
        }
        showPopUp("Friend removed.");
        showEmptyChatPanel();
    }

    await loadUsers();
    await loadFriendRequests();
}

export async function checkFriendStatus() {
    if (!state.currentUuid || !state.currentChatUuid) return;
    const { data: friends, error } = await apiCheckFriendStatus(state.currentUuid, state.currentChatUuid);
    if (error) {
        console.error("Failed to check friend status", error.message);
        return;
    }
    if (!friends || friends.status !== "accepted") {
        showEmptyChatPanel();
    }
}
