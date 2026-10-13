export function displaySearchResults(users, emptyMessage = "No users found") {
    const resultsContainer = document.getElementById("search-results");
    if (!resultsContainer) return;

    resultsContainer.textContent = "";

    if (!users || users.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.className = "list-group-item text-muted";
        emptyItem.textContent = emptyMessage;
        resultsContainer.appendChild(emptyItem);
        return;
    }

    users.forEach((user) => {
        const listItem = document.createElement("li");
        listItem.className = "list-group-item d-flex justify-content-between align-items-center";

        const wrapper = document.createElement("div");
        wrapper.className = "d-flex align-items-center gap-2";

        const profileDiv = document.createElement("div");
        profileDiv.className = "search-friend";

        const icon = document.createElement("i");
        icon.className = "bi bi-person";
        profileDiv.appendChild(icon);

        const usernameText = document.createElement("span");
        usernameText.textContent = user.username;

        wrapper.appendChild(profileDiv);
        wrapper.appendChild(usernameText);

        const addButton = document.createElement("button");
        addButton.type = "button";
        addButton.className = "btn btn-success btn-sm";
        addButton.textContent = "Add Friend";
        addButton.dataset.userId = user.id;

        listItem.appendChild(wrapper);
        listItem.appendChild(addButton);
        resultsContainer.appendChild(listItem);
    });
}

export function displayCurrentFriends(acceptedFriends, currentUuid) {
    const currentFriendsList = document.getElementById("current-friends-list");
    if (!currentFriendsList) return;

    currentFriendsList.textContent = "";

    if (!acceptedFriends || acceptedFriends.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.className = "list-group-item text-muted";
        emptyItem.textContent = "No friends yet";
        currentFriendsList.appendChild(emptyItem);
        return;
    }

    acceptedFriends.forEach((friendRow) => {
        const listItem = document.createElement("li");
        listItem.className = "list-group-item d-flex justify-content-between align-items-center current-friends";

        const otherUsername = friendRow.other_username
            || (friendRow.user_id === currentUuid ? friendRow.receiver_username : friendRow.sender_username);

        const container = document.createElement("div");
        container.className = "d-flex align-items-center gap-2";

        const profileDiv = document.createElement("div");
        profileDiv.className = "current-friend";

        const friendListIcon = document.createElement("i");
        friendListIcon.className = "bi bi-person-fill";
        profileDiv.appendChild(friendListIcon);

        const usernameText = document.createElement("span");
        usernameText.textContent = otherUsername;

        container.appendChild(profileDiv);
        container.appendChild(usernameText);

        const actionContainer = document.createElement("div");
        actionContainer.className = "d-flex gap-2";

        const messageButton = document.createElement("button");
        messageButton.type = "button";
        messageButton.title = "message this friend";
        messageButton.className = "btn btn-primary btn-sm message-btn";

        const messageIcon = document.createElement("i");
        messageIcon.className = "bi bi-chat-dots";
        messageButton.appendChild(messageIcon);

        messageButton.dataset.action = "message";
        messageButton.dataset.requestId = friendRow.id;

        const targetUserUuid = friendRow.user_id === currentUuid ? friendRow.friend_id : friendRow.user_id;
        messageButton.dataset.targetUserId = targetUserUuid;
        messageButton.dataset.targetUsername = otherUsername;

        const unfriendButton = document.createElement("button");
        unfriendButton.type = "button";
        unfriendButton.title = "unfriend this friend";
        unfriendButton.className = "btn btn-danger btn-sm unfriend-btn";

        const unfriendIcon = document.createElement("i");
        unfriendIcon.className = "bi bi-person-dash";
        unfriendButton.appendChild(unfriendIcon);

        unfriendButton.dataset.action = "unfriend";
        unfriendButton.dataset.requestId = friendRow.id;

        actionContainer.appendChild(messageButton);
        actionContainer.appendChild(unfriendButton);

        listItem.appendChild(container);
        listItem.appendChild(actionContainer);
        currentFriendsList.appendChild(listItem);
    });
}

export function displayFriendRequests(requests, currentUuid) {
    const requestList = document.getElementById("friend-request-list");
    if (!requestList) return;

    requestList.textContent = "";

    if (!requests || requests.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.className = "list-group-item text-muted";
        emptyItem.textContent = "No pending friend requests";
        requestList.appendChild(emptyItem);
        return;
    }

    requests.forEach((requestRow) => {
        const listItem = document.createElement("li");
        listItem.className = "list-group-item d-flex justify-content-between align-items-center friend-requests";

        const wrapper = document.createElement("div");
        wrapper.className = "d-flex align-items-center gap-2";

        const friendIcon = document.createElement("div");
        friendIcon.className = "incoming-request";

        const friendListIcon = document.createElement("i");
        friendListIcon.className = "bi bi-person-exclamation";
        friendIcon.appendChild(friendListIcon);

        const leftText = document.createElement("span");
        const actionContainer = document.createElement("div");
        actionContainer.className = "d-flex gap-2";

        const isSender = requestRow.user_id === currentUuid;
        const isReceiver = requestRow.friend_id === currentUuid;
        const isPending = requestRow.status === "pending";

        if (isSender && isPending) {
            leftText.textContent = `To : ${requestRow.receiver_username} (Pending)`;

            const cancelButton = document.createElement("button");
            cancelButton.type = "button";
            cancelButton.className = "btn btn-danger btn-sm";
            cancelButton.textContent = "Cancel";
            cancelButton.dataset.requestId = requestRow.id;
            cancelButton.dataset.action = "cancel";

            actionContainer.appendChild(cancelButton);
        }

        if (isReceiver && isPending) {
            leftText.textContent = `From : ${requestRow.sender_username}`;

            const acceptButton = document.createElement("button");
            acceptButton.type = "button";
            acceptButton.className = "btn btn-success btn-sm";
            acceptButton.textContent = "Accept";
            acceptButton.dataset.requestId = requestRow.id;
            acceptButton.dataset.action = "accept";

            const declineButton = document.createElement("button");
            declineButton.type = "button";
            declineButton.className = "btn btn-danger btn-sm";
            declineButton.textContent = "Decline";
            declineButton.dataset.requestId = requestRow.id;
            declineButton.dataset.action = "decline";

            actionContainer.appendChild(acceptButton);
            actionContainer.appendChild(declineButton);
        }

        wrapper.appendChild(friendIcon);
        wrapper.appendChild(leftText);

        listItem.appendChild(wrapper);
        listItem.appendChild(actionContainer);
        requestList.appendChild(listItem);
    });
}
