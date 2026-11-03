<img src="public/images/favicon_io/android-chrome-512x512.png" alt="WebTalk logo" width="96">

 [!WARNING]
> Readme is inaccurate right now to be updated later since the src folder is being modified


# WebTalk 💬

[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vitejs.dev)
[![Supabase](https://img.shields.io/badge/Supabase-Backend-3ECF8E?logo=supabase&logoColor=white)](https://supabase.com)
[![Bootstrap](https://img.shields.io/badge/Bootstrap-5-7952B3?logo=bootstrap&logoColor=white)](https://getbootstrap.com)

> A real-time chat app built with vanilla JavaScript, Vite, and Supabase — no custom backend server required.

WebTalk handles authentication, friend management, live presence, and rich media messaging inside a responsive, installable multi-panel interface. The client talks to Supabase directly, with Row Level Security policies deciding who can see and change what.

> [!WARNING]
> New account creation is currently disabled in the Supabase project. The app is operating in **sign-in-only mode** for existing users. The registration page and code remain in the repository for later re-enablement.

## Features

- **Authentication** — email/password and Google sign-in for existing users via Supabase Auth
- **Friend system** — send, accept, decline, cancel, and remove friend requests, with database constraints that prevent duplicate or self-directed requests
- **Real-time messaging** — messages, friend requests, and profile changes sync instantly through Supabase Realtime
- **Live presence** — see when a friend is currently online
- **Rich media sharing** — images (compressed client-side before upload), video, audio, and documents
- **Chat navigation** — open a conversation directly and use browser back/forward navigation
- **Account controls** — change your username, contact support, or request account deletion
- **Installable PWA** — offline-friendly caching via a service worker, with safe-area handling for mobile devices


## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | HTML, CSS, vanilla JavaScript (ES modules) |
| Build tool | Vite 8 (multi-page setup) |
| Backend | Supabase — Auth, Postgres, Realtime, Storage |
| UI | Bootstrap 5, Bootstrap Icons |
| Utilities | browser-image-compression |

## Project structure (will change soon due to the src refactor and bug fixing and optmization)
new goal structure

```
WebTalk/
├─ index.html                  login page.
├─ create.html                 sign-up page.
├─ homePage.html               the website homepage
│                              EDIT in step 10: the <MAIN SCRIPT> line changes from appState.js to main.js
├─ vite.config.js              the script that opens the local build upon npm run dev
├─ package.json / package-lock.json / README.md / .gitignore
├─ css/                        the designs
├─ images/favicon_io/          favicons
├─ public/                     sw.js (service worker, network-first) · site.webmanifest · images/
├─ supabase/                   config.toml · migrations/ (schema + RLS hardening SQL)
├─ .env.local                  (git-ignored) VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_GEMENI_API
├─ test.html, z_myFolder/      (git-ignored) self files
├─ node_modules/, dist/        (git-ignored) local storage container for dependencies, generated build tool by vite
│
└─ src/
   ├─ account/                                         ── login / sign-up pages (not part of the split)
   │  ├─ session.js              7   (unchanged) if already logged in → redirect to /homePage.html
   │  ├─ checkBox.js             6   (unchanged) "show password" checkbox
   │  ├─ loginEmail.js          33   (unchanged) email + password sign-in
   │  ├─ loginGoogle.js         28   (unchanged) Google OAuth sign-in
   │  └─ registerEmail.js       49   (unchanged) sign-up
   ├─ analytics/
   │  └─ vercel.js               2   (unchanged) Vercel analytics inject()
   ├─ pwa/
   │  └─ pwa.js                  8   (unchanged) registers /sw.js
   ├─ config/
   │  └─ supabaseClient.js      17   (unchanged) THE shared Supabase connection (reads VITE_ env vars)
   │
   └─ homepage/                                        ── the chat app
      ├─ main.js               ~211  RENAMED  ← what is left of appState.js: startup order + top-level listeners
      ├─ checkSessionHomePage.js 43  (unchanged) checkUserSession(): redirect if no session / deactivated
      ├─ settings.js           263   EDIT       support form · deactivation request · change username · logout
      │
      ├─ state/                                       NEW folder
      │  └─ appState.js        ~32   NEW   the shared-memory object. Imports NOTHING
      │
      ├─ friends/
      │  ├─ fetchAllUsers.js    36   (unchanged) query: every active user except me
      │  ├─ fetchConnectedUsers.js 42 EDIT      query: ids of everyone I'm already connected to (friend or pending)
      │  ├─ friendLoaders.js  ~124   NEW   READ side: load lists → save in appState → redraw
      │  ├─ friendActions.js  ~169   NEW   WRITE side: change the friends table, then refresh
      │  └─ friendButtons.js   ~100  NEW   WIRE side: click on a list → call an action
      │
      ├─ chat/                                        NEW folder
      │  ├─ chatPanel.js      ~109   NEW   show / hide the chat panel, header text, phone layout
      │  ├─ messages.js       ~341   NEW   send, load + draw, delete messages
      │  ├─ openChat.js        ~47   NEW   open one conversation (the orchestrator)
      │  └─ fileUpload.js     ~143   NEW   paperclip: validate, compress, upload, record
      │
      ├─ realtime/
      │  ├─ realTimeClean.js    31   EDIT       closes all 4 channels (logout / page unload)
      │  └─ channels.js       ~219   NEW   ALL live WebSocket code: presence, messages, profiles, friends
      │
      ├─ profile/
      │  ├─ createProfile.js    49   (unchanged) first login: insert the profiles row
      │  └─ loadProfile.js      42   EDIT       fills username/email inputs, sets appState.myUsername
      │
      ├─ online_status/
      │  └─ userStatus.js       11   (unchanged) "You are offline" / "back online" popups
      │
      └─ ui/
         ├─ friendLists.js     299   (unchanged) 4 renderers: chat list · current friends · add-friend results · pending requests
         ├─ popUp.js            23   (unchanged) showPopUp(): the 5-second alert in #container-top
         └─ tabs.js             31   (unchanged) tab switching
```

## Getting started

### Prerequisites

- Node.js 20.19+ or 22.12+
- A [Supabase](https://supabase.com) project

### 1. Clone and install

```bash
git clone https://github.com/Nova135710/Web-Talk.git
cd Web-Talk
npm install
```

### 2. Configure environment variables

Create a `.env.local` file in the project root:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```


### 3. Run the app

```bash
npm run dev
```

Vite opens `index.html` by default. The app uses three entry pages: `index.html` (sign in), `create.html` (registration UI, currently unavailable while Supabase sign-ups are disabled), and `homePage.html` (the app itself, once signed in).

### 4. Build for production

```bash
npm run build
npm run preview
```


## gemeni google ai studio setup
```
npm install @google/genai
```

## commands to pull latest database scheme
```
npx supabase login                                    # one-time auth
npx supabase init                                      # one-time, creates supabase/ folder
npx supabase link --project-ref <your-project-ref>     # one-time, connects to your live project
npx supabase db pull --schema public,storage           # run again anytime you change RLS/schema
                                                        # via the dashboard and want it reflected git

npx supabase db dump --linked --schema public -f schema.sql

npx supabase db dump --linked --data-only --schema public -f data.sql

npx supabase db dump --linked --role-only -f roles.sql


```