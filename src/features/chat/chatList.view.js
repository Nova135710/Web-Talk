export function displayChatFriends(acceptedFriends, currentUuid) {
    const chatList = document.getElementById("chat-list");
    if (!chatList) return;

    chatList.textContent = "";

    if (!acceptedFriends || acceptedFriends.length === 0) {
        const emptyItem = document.createElement("li");
        emptyItem.className = "list-group-item d-flex justify-content-between align-items-center";
        emptyItem.textContent = "No Chats Yet...";
        chatList.appendChild(emptyItem);
        return;
    }

    acceptedFriends.forEach((friendRow) => {
        const listItem = document.createElement("li");
        listItem.className = "list-group-item d-flex justify-content-between align-items-center current-chat";

        const otherUsername = friendRow.other_username
            || (friendRow.user_id === currentUuid ? friendRow.receiver_username : friendRow.sender_username);

        const infoWrapper = document.createElement("div");
        infoWrapper.className = "d-flex align-items-center gap-2";

        const friendWrapper = document.createElement("div");
        friendWrapper.style.display = "flex";
        friendWrapper.style.flexDirection = "column";

        const tapToOpenChat = document.createElement("span");
        tapToOpenChat.textContent = "Tap to open chat";
        tapToOpenChat.className = "tap-to-open-chat";

        const friendIcon = document.createElement("div");
        friendIcon.classList.add("friend-icon", "no-type-cursor");
        friendIcon.textContent = otherUsername ? otherUsername[0].toUpperCase() : "?";

        const usernameText = document.createElement("span");
        usernameText.className = "current-chat-friends";
        usernameText.textContent = otherUsername;

        friendWrapper.appendChild(usernameText);
        friendWrapper.appendChild(tapToOpenChat);

        infoWrapper.appendChild(friendIcon);
        infoWrapper.appendChild(friendWrapper);

        const targetUserUuid = friendRow.user_id === currentUuid ? friendRow.friend_id : friendRow.user_id;

        listItem.dataset.targetUserId = targetUserUuid;
        listItem.dataset.targetUsername = otherUsername;

        const messageButton = document.createElement("button");
        messageButton.type = "button";
        messageButton.className = "btn btn-primary btn-sm";
        messageButton.textContent = "Message";
        messageButton.dataset.action = "message";
        messageButton.dataset.requestId = friendRow.id;
        messageButton.dataset.targetUserId = targetUserUuid;
        messageButton.dataset.targetUsername = otherUsername;

        listItem.appendChild(infoWrapper);
        listItem.appendChild(messageButton);
        chatList.appendChild(listItem);
    });
}
