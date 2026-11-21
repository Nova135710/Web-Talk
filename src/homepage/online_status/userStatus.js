// real time listener if user went online or offline

window.addEventListener('offline', () => {
    alert("You Are Currently Offline!");
});

window.addEventListener('online', () => {
    alert("Welcome Back Online!");
});