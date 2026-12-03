import { supabaseClient } from "../../config/supabaseClient.js";
import { appState } from "../state/appState.js";
import { showPopUp } from "../ui/popUp.js";
import { cleanupRealtimeChannels } from "../realtime/realTimeClean.js";
import { loadCurrentUserProfile } from "../profile/loadProfile.js";
import { displayTalkie, hideTalkie } from "../ui/friendLists.js";
import {
    backButtonMobile,
    showEmptyChatPanel,
} from "../chat/chatPanel.js";

// a username variable holder to prent multiple username update
let isUpdatingUsername = false;

// the toggle element and the saved prerference on localStorage
const talkieToggle = document.getElementById("disableNova");
const savedSetting = localStorage.getItem('novaDisabled');

// sets a value in appState to decide
appState.isTalkieDisabled = savedSetting === "true";

if (talkieToggle) {
    // changed the state of toggle based on the current preference
    talkieToggle.checked = appState.isTalkieDisabled;

    talkieToggle.addEventListener("change", (event) => {
        // sets appState and localStorage value once its checked based on the current event
        appState.isTalkieDisabled = event.currentTarget.checked;
        localStorage.setItem("novaDisabled", String(appState.isTalkieDisabled));

        if (appState.isTalkieDisabled === false) {
            displayTalkie();
        } else if (appState.isTalkieDisabled === true) {
            hideTalkie();
            if (appState.currentConversationUuid === "talkie-ai-assistant") {
                showPopUp("Talkie AI is disabled, closing chat now...");
                // empty chat panel pc version
                showEmptyChatPanel();

                // the html elements not used in the ai assistant chat
                let onlineStatusRemove = document.getElementById("friend-container");
                let btnMessageFile = document.getElementById("btn-message-files");
                let messageFile = document.getElementById("message-files");

                if (onlineStatusRemove && onlineStatusRemove.style.display === "none" &&
                    btnMessageFile && btnMessageFile.style.display === "none" &&
                    messageFile && messageFile.style.display === "none") {

                    onlineStatusRemove.style.display = "";
                    btnMessageFile.style.display = "";
                    messageFile.style.display = "";
                }



                // increments the navigation version
                appState.navigationVersion++;

                // the new url defined as var const
                const url = new URL(window.location.href);

                // modify the url var deletes the entire chat url in window
                url.searchParams.delete("chat");

                // push the actual values as now empty
                history.pushState({}, "", url)

                if (appState.isMobile) {
                    // empty chat panel mobile
                    backButtonMobile();
                }
            }
        }
    });
}

// contact settings
const contactBtn = document.getElementById("btn-contact-support");

if (contactBtn) {
    contactBtn.addEventListener("click", async () => {

        const { data: userData, error: userError } = await supabaseClient.auth.getUser();

        if (userError || !userData.user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        const message = prompt("What is your issue or feedback?");

        if (message === null) {
            showPopUp("Account Deletion Cancelled");
            return;
        }

        const trimmedMessage = message.trim();

        if (!trimmedMessage) {
            showPopUp("Message cannot be empty");
            return;
        }

        if (trimmedMessage.length < 3) {
            showPopUp("Please state at least 3 or more character of whats ur feedback or help needed?");
            return;
        }

        const { error } = await supabaseClient
            .from("support")
            .insert({
                user_id: userData.user.id,
                user_email: userData.user.email,
                message: message.trim()
            });

        if (error) {
            showPopUp("Error sending message.");
            console.error("Support insert error:", error.message);
            return;
        }

        showPopUp("Thank you for your message.");
        console.log("contact messaged sent");
    });
}


// request acccount deletion and deactivate account settings
const deletetBtn = document.getElementById("btn-request-deletion");

if (deletetBtn) {
    deletetBtn.addEventListener("click", async (event) => {

        const { data: userData, error: userError } = await supabaseClient.auth.getUser();

        if (userError || !userData.user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        const message = prompt("Why are u deactivating ur account?");

        if (message === null) {
            showPopUp("Account Deletion Cancelled");
            return;
        }

        const trimmedMessage = message.trim();

        if (!trimmedMessage) {
            showPopUp("Message cannot be empty");
            return;
        }

        if (trimmedMessage.length < 3) {
            showPopUp("Please state at least 3 or more character of why are deactivating your account");
            return;
        }

        const { error } = await supabaseClient
            .from("account deactivation requests")
            .insert({
                user_id: userData.user.id,
                user_email: userData.user.email,
                message: trimmedMessage
            });

        if (error) {
            showPopUp("Error sending message.");
            console.error("Support insert error:", error.message);
            return;
        }

        const { error: error2 } = await supabaseClient
            .from('profiles')
            .update({ status: false })
            .eq("id", userData.user.id)
            .select();

        if (error2) {
            showPopUp("Error while deactivating account.");
            console.error("Error insert error:", error2.message);
            return;
        }


        logOut();
        console.log("account deactivated");
        alert("Submitted, Account is now Deactivated\n\nEmail: jobparado13@gmail.com with the subject Account Reactivation Webtalk for account to be active again");
    });
};


// change username settings
let btnChangeUsername = document.getElementById("btn-change-username");
let btnDiscardChanges = document.getElementById("btn-discard-changes");
let btnApplyChanges = document.getElementById("btn-apply-changes");
let inputUserField = document.getElementById("username");

let currentUsername;

function setCurrentUsername() {
    currentUsername = document.getElementById("username").value.trim();
}

if (btnChangeUsername) {
    btnChangeUsername.addEventListener("click", async (event) => {
        btnDiscardChanges.removeAttribute("disabled");
        btnApplyChanges.removeAttribute("disabled");
        inputUserField.readOnly = false;
        setCurrentUsername();
    });
};

if (btnDiscardChanges) {
    btnDiscardChanges.addEventListener("click", async (event) => {
        await loadCurrentUserProfile();
        showPopUp("Changes are discarded");

        btnDiscardChanges.setAttribute("disabled", "");
        btnApplyChanges.setAttribute("disabled", "");
        inputUserField.readOnly = true;
        currentUsername = "";
    });
};

if (btnApplyChanges) {
    btnApplyChanges.addEventListener("click", async (event) => {
        // Prevent multiple simultaneous updates
        if (isUpdatingUsername) {
            showPopUp("Username update in progress...");
            return;
        }

        const { data: userData, error: userError } = await supabaseClient.auth.getUser();

        if (userError || !userData.user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        let usernameInput = document.getElementById("username").value.trim();

        if (!usernameInput || !usernameInput.trim()) {
            showPopUp("Username cannot be empty.");
            loadCurrentUserProfile();
            return;
        }

        if (usernameInput.length > 30) {
            showPopUp("Username must be 30 characters max or less");
            loadCurrentUserProfile();
            return
        }

        if (usernameInput === currentUsername) {
            showPopUp("Old username cannot be the same as new one");
            loadCurrentUserProfile();
            return
        }

        // calls the default to be the new one success
        setCurrentUsername();

        // Set flag to prevent race conditions
        isUpdatingUsername = true;

        const { data, error } = await supabaseClient
            .from('profiles')
            .update({ username: usernameInput })
            .eq("id", userData.user.id)
            .select();

        if (error) {
            showPopUp("Error updating username: " + error.message);
            console.error("Update error:", error);
            isUpdatingUsername = false;
            return;
        }

        // Add small delay to ensure database fully commits
        await new Promise(resolve => setTimeout(resolve, 300));

        showPopUp("Username updated successfully!");

        // Reload profile after update is committed
        await loadCurrentUserProfile();

        // Clear the flag
        isUpdatingUsername = false;

        btnDiscardChanges.setAttribute("disabled", "");
        btnApplyChanges.setAttribute("disabled", "");
        inputUserField.readOnly = true;
        console.log("username update sucess");
    });
};


// logout functions settings
const logoutButton = document.getElementById("btn-logout");

if (logoutButton) {
    logoutButton.addEventListener("click", logOut);
}

async function logOut() {

    await cleanupRealtimeChannels();

    const { error } = await supabaseClient.auth.signOut({ scope: "local" });

    if (error) {
        console.log(error.message);
        return;
    }

    appState.currentUuid = null;
    appState.currentChatUuid = null;
    appState.currentChatUsername = "";
    appState.currentConversationUuid = null;
    appState.allChatFriends = [];
    appState.isRefreshingUsernameViews = false;

    console.log("log out sucess");
    window.location.replace(appState.loginPageUrl);
}
