// enables the progressive web app (PWA)
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {

        navigator.serviceWorker.register('/sw.js')
            .then(reg => console.log('PWA Active'))
            .catch(err => console.log('PWA Error', err));
    });
}