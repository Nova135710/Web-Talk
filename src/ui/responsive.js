import { MOBILE_BREAKPOINT } from "../core/constants.js";

export function createResponsiveController() {
    const mediaQuery = window.matchMedia(MOBILE_BREAKPOINT);

    function showChat() {
        document.querySelector(".middle")?.style.setProperty("display", "none");
        document.querySelector(".sidebar-left")?.style.setProperty("display", "none");
        document.querySelector(".sidebar-right")?.style.setProperty("display", "flex");
    }

    function showNavigation() {
        document.querySelector(".middle")?.style.removeProperty("display");
        document.querySelector(".sidebar-left")?.style.removeProperty("display");
        document.querySelector(".sidebar-right")?.style.removeProperty("display");
        document.querySelector(".sidebar-right .content-2")?.classList.remove("is-visible");
    }

    function handleChange(event) {
        const isMobile = event.matches;
        if (!isMobile) {
            showNavigation();
        }
        return isMobile;
    }

    return {
        get isMobile() {
            return mediaQuery.matches;
        },
        showChat,
        showNavigation,
        handleChange,
        start(onChange) {
            onChange(handleChange(mediaQuery));
            mediaQuery.addEventListener("change", (event) => onChange(handleChange(event)));
        },
    };
}
