export function setupPasswordToggle(containerId, inputId) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.addEventListener("change", (event) => {
        const passwordInput = document.getElementById(inputId);
        if (passwordInput) {
            passwordInput.type = event.target.checked ? "text" : "password";
        }
    });
}
