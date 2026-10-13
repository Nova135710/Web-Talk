import { loadCurrentUserProfile, logOut,showPopUp } from "../homePage.js";
import { getCurrentUser, updateUsername, setProfileStatus } from "../api/profiles.js";
import { createSupportRequest, createDeactivationRequest } from "../api/support.js";


let isUpdatingUsername = false;

const contactBtn = document.getElementById("btn-contact-support");

if (contactBtn) {
    contactBtn.addEventListener("click", async (event) => {
        event.preventDefault();

        const { user, error: userError } = await getCurrentUser();

        if (userError || !user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        const message = prompt("What is your issue or feedback?");

        if (message === null) {
            showPopUp("Support message cancelled.");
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

        const { error } = await createSupportRequest(user, trimmedMessage);

        if (error) {
            showPopUp("Error sending message.");
            console.error("Support insert error:", error.message);
            return;
        }

        showPopUp("Thank you for your message.");
    });
}

const deletetBtn = document.getElementById("btn-request-deletion");

if (deletetBtn) {
    deletetBtn.addEventListener("click", async (event) => {
        event.preventDefault();

        const { user, error: userError } = await getCurrentUser();

        if (userError || !user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        const message = prompt("Why are u deactivating ur account?");

            if (message === null) {
                showPopUp("Account deactivation cancelled.");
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

            const { error } = await createDeactivationRequest(user, trimmedMessage);

            if (error) {
                showPopUp("Error sending message.");
                console.error("Support insert error:", error.message);
                return;
            }

            const { error: statusError } = await setProfileStatus(user.id, false);

            if(statusError) {
                showPopUp("Error while deactivating account.");
                console.error("Error updating account status:", statusError.message);
                return;
            }


        logOut();
        alert("Submitted, Account is now Deactivated\n\nEmail: jobparado06@gmail.com with the subject Account Reactivation Webtalk for account to be active again");
    });
};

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

        const { user, error: userError } = await getCurrentUser();

        if (userError || !user) {
            showPopUp("Session expired. Please log in again.");
            return;
        }

        let usernameInput = document.getElementById("username").value.trim();

        if (!usernameInput || !usernameInput.trim()) {
            showPopUp("Username cannot be empty.");
            loadCurrentUserProfile();
            return;
        }

        if (usernameInput.length > 16) {
            showPopUp("Username must be 16 characters or less");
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

        const { error } = await updateUsername(user.id, usernameInput);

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
    });
};