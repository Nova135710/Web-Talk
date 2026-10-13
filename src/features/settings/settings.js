import { getCurrentUser, getProfile, updateUsername, setProfileStatus } from "../../api/profiles.js";
import { createSupportRequest, createDeactivationRequest } from "../../api/support.js";
import { showPopUp } from "../../ui/popup.js";
import { logOut } from "../auth/session.js";

let isUpdatingUsername = false;
let currentUsername = "";

export async function loadCurrentUserProfile() {
    const { user, error: userError } = await getCurrentUser();
    if (userError || !user) {
        return;
    }

    const { data: profile, error: profileError } = await getProfile(user.id, "email, username, id");
    if (profileError || !profile) {
        console.error("Failed to load profile:", profileError?.message);
        return;
    }

    const usernameInput = document.getElementById("username");
    const emailInput = document.getElementById("email");

    if (usernameInput) {
        usernameInput.value = profile.username ?? "";
    }
    if (emailInput) {
        emailInput.value = profile.email ?? "";
    }
}

function setCurrentUsername() {
    const input = document.getElementById("username");
    currentUsername = input ? input.value.trim() : "";
}

export function initSettings() {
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
                showPopUp("Please state at least 3 or more characters of what feedback or help is needed.");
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

    const deleteBtn = document.getElementById("btn-request-deletion");
    if (deleteBtn) {
        deleteBtn.addEventListener("click", async (event) => {
            event.preventDefault();
            const { user, error: userError } = await getCurrentUser();
            if (userError || !user) {
                showPopUp("Session expired. Please log in again.");
                return;
            }

            const message = prompt("Why are you deactivating your account?");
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
                showPopUp("Please state at least 3 or more characters of why you are deactivating your account");
                return;
            }

            const { error } = await createDeactivationRequest(user, trimmedMessage);
            if (error) {
                showPopUp("Error sending message.");
                console.error("Support insert error:", error.message);
                return;
            }

            const { error: profileError } = await setProfileStatus(user.id, false);
            if (profileError) {
                showPopUp("Error while deactivating account.");
                console.error("Error updating account status:", profileError.message);
                return;
            }

            await logOut();
            alert("Submitted, Account is now Deactivated\n\nEmail: jobparado06@gmail.com with the subject Account Reactivation Webtalk for account to be active again");
        });
    }

    const btnChangeUsername = document.getElementById("btn-change-username");
    const btnDiscardChanges = document.getElementById("btn-discard-changes");
    const btnApplyChanges = document.getElementById("btn-apply-changes");
    const inputUserField = document.getElementById("username");

    if (btnChangeUsername) {
        btnChangeUsername.addEventListener("click", () => {
            btnDiscardChanges?.removeAttribute("disabled");
            btnApplyChanges?.removeAttribute("disabled");
            if (inputUserField) inputUserField.readOnly = false;
            setCurrentUsername();
        });
    }

    if (btnDiscardChanges) {
        btnDiscardChanges.addEventListener("click", async () => {
            await loadCurrentUserProfile();
            showPopUp("Changes are discarded");
            btnDiscardChanges.setAttribute("disabled", "");
            btnApplyChanges?.setAttribute("disabled", "");
            if (inputUserField) inputUserField.readOnly = true;
            currentUsername = "";
        });
    }

    if (btnApplyChanges) {
        btnApplyChanges.addEventListener("click", async () => {
            if (isUpdatingUsername) {
                showPopUp("Username update in progress...");
                return;
            }

            const { user, error: userError } = await getCurrentUser();
            if (userError || !user) {
                showPopUp("Session expired. Please log in again.");
                return;
            }

            const usernameInput = inputUserField?.value.trim() ?? "";
            if (!usernameInput) {
                showPopUp("Username cannot be empty.");
                await loadCurrentUserProfile();
                return;
            }

            if (usernameInput.length > 16) {
                showPopUp("Username must be 16 characters or less");
                await loadCurrentUserProfile();
                return;
            }

            if (usernameInput === currentUsername) {
                showPopUp("Old username cannot be the same as new one");
                await loadCurrentUserProfile();
                return;
            }

            setCurrentUsername();
            isUpdatingUsername = true;

            const { error } = await updateUsername(user.id, usernameInput);
            if (error) {
                showPopUp("Error updating username: " + error.message);
                console.error("Update error:", error);
                isUpdatingUsername = false;
                return;
            }

            await new Promise((resolve) => setTimeout(resolve, 300));
            showPopUp("Username updated successfully!");
            await loadCurrentUserProfile();

            isUpdatingUsername = false;
            btnDiscardChanges?.setAttribute("disabled", "");
            btnApplyChanges.setAttribute("disabled", "");
            if (inputUserField) inputUserField.readOnly = true;
        });
    }
}
