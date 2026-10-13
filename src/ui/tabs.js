export function initTabs() {
    const tabLinks = document.querySelectorAll(".tab-link");
    const tabContents = document.querySelectorAll(".tab-content");

    function showTab(tabName) {
        tabLinks.forEach((link) => {
            link.classList.toggle("is-active", link.dataset.tab === tabName);
        });
        tabContents.forEach((content) => {
            content.classList.toggle("is-visible", content.dataset.tabContent === tabName);
        });
    }

    tabLinks.forEach((link) => {
        link.addEventListener("click", (event) => {
            event.preventDefault();
            showTab(link.dataset.tab);
        });
    });

    if (tabLinks.length > 0) {
        showTab(tabLinks[0].dataset.tab);
    }
}

export function getVisibleTabName() {
    const visibleTab = document.querySelector(".tab-content.is-visible");
    return visibleTab?.dataset.tabContent || "chats";
}
