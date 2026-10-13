import { state } from "../state/appState.js";
import { MOBILE_BREAKPOINT } from "../core/constants.js";

export const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT);

export function showChatsMobile() {
    const middleContent = document.querySelector(".middle");
    const sidebarLeft = document.querySelector(".sidebar-left");
    const sidebarRight = document.querySelector(".sidebar-right");

    if (middleContent) middleContent.style.display = "none";
    if (sidebarLeft) sidebarLeft.style.display = "none";
    if (sidebarRight) sidebarRight.style.display = "flex";
}

export function backButtonMobile() {
    const middleContent = document.querySelector(".middle");
    const sidebarLeft = document.querySelector(".sidebar-left");
    const sidebarRight = document.querySelector(".sidebar-right");

    if (middleContent) middleContent.style.display = "";
    if (sidebarLeft) sidebarLeft.style.display = "";
    if (sidebarRight) sidebarRight.style.display = "";

    const content2 = document.querySelector(".sidebar-right .content-2");
    if (content2) content2.classList.remove("is-visible");
}

export function handleDeviceChange(event) {
    if (event.matches) {
        state.isMobile = true;
    } else {
        state.isMobile = false;

        const els = document.querySelectorAll(".middle, .sidebar-left, .sidebar-right");
        els.forEach(el => {
            el.style.display = "";
        });

        const content2 = document.querySelector(".sidebar-right .content-2");
        const content1 = document.querySelector(".sidebar-right .content-1");
        if (content2) content2.classList.remove("is-visible");
        if (content1) content1.style.display = "";
    }
}

export function applySafeAreaFix() {
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            document.body.style.display = "none";
            // force reflow
            void document.body.offsetHeight;
            document.body.style.display = "";
        });
    });
}
