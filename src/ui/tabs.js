const tabLinks = document.querySelectorAll(".tab-link");
const tabContents = document.querySelectorAll(".tab-content");

// toggles which tab to show and passes the arguments to parameters 
function showTab(tabName) {

    tabLinks.forEach((link) => {
        const isCurrent = link.dataset.tab === tabName;
        link.classList.toggle("is-active", isCurrent);
    });


    tabContents.forEach((contentBlock) => {
        const shouldShow = contentBlock.dataset.tabContent === tabName;
        contentBlock.classList.toggle("is-visible", shouldShow);
    });
}

// walks through for each tab as link var and with event listener if clicked on any tab passes the new last clicked value 
tabLinks.forEach((link) => {
    link.addEventListener("click", (event) => {

        const tabName = link.dataset.tab;

        showTab(tabName);
    });
});

// checks if tabs count is more than 0 if true start displaying first default tab
if (tabLinks.length > 0) {
    showTab(tabLinks[0].dataset.tab);
}