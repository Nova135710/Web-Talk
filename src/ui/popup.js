export function showPopUp(text) {
    const popupContainer = document.getElementById("container-top");

    if(!popupContainer) {
        return;
    }

    popupContainer.textContent = "";

    const alertDiv = document.createElement("div");
    alertDiv.className = "alert alert-primary";
    alertDiv.setAttribute("role", "alert");
    alertDiv.textContent = text;

    popupContainer.appendChild(alertDiv);

    // cancel the old timer so it cannot remove this new popup early.
    clearTimeout(window.webTalkPopupTimeout);

    // start a fresh five second timer for the newest popup.
    window.webTalkPopupTimeout = setTimeout(() => {
        popupContainer.textContent = "";
    }, 5000);
}